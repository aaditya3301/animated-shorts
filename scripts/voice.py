"""Voice step: story.json -> narration.wav + timeline.json.

For every scene in src/stories/<slug>/story.json this script
  1. speaks the narration (Kokoro on CPU, edge-tts for Hindi, or ElevenLabs when connected),
  2. gets a start/end time for every word,
  3. joins the scenes into one narration track with a short gap between them,
  4. writes public/stories/<slug>/narration.wav and src/stories/<slug>/timeline.json.

The Remotion composition reads timeline.json, so scene lengths always follow the voice.

Usage:  .venv/Scripts/python scripts/voice.py <slug> [--force]
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import difflib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
SR = 24000  # Kokoro's native rate; edge audio is resampled to it.



def load_config() -> dict:
    """shorts.config.json, then shorts.config.local.json on top (same rules as scripts/config.mjs)."""
    def merge(a: dict, b: dict) -> dict:
        out = dict(a)
        for k, v in b.items():
            out[k] = merge(a[k], v) if isinstance(v, dict) and isinstance(a.get(k), dict) else v
        return out

    cfg: dict = {}
    for name in ("shorts.config.json", "shorts.config.local.json"):
        f = ROOT / name
        if f.exists():
            cfg = merge(cfg, json.loads(f.read_text(encoding="utf-8")))
    return cfg


CONFIG = load_config()
WHISPER_BIN = os.environ.get("WHISPER_BIN", CONFIG.get("whisper", {}).get("bin", "whisper-cli"))
_wm = os.environ.get("WHISPER_MODEL_EN", CONFIG.get("whisper", {}).get("model", "models/ggml-base.en.bin"))
WHISPER_MODEL_EN = str(_wm if Path(_wm).is_absolute() else ROOT / _wm)


# ---------------------------------------------------------------- text helpers

def script_words(text: str) -> list[str]:
    return text.split()


def norm(word: str) -> str:
    return re.sub(r"[^\w\u0900-\u097F]", "", word.lower())


# ---------------------------------------------------------------- engines

_kokoro = None


def kokoro_say(text: str, voice: str, speed: float, lang: str) -> np.ndarray:
    global _kokoro
    if _kokoro is None:
        from kokoro_onnx import Kokoro

        _kokoro = Kokoro(
            str(ROOT / "models" / "kokoro-v1.0.onnx"),
            str(ROOT / "models" / "voices-v1.0.bin"),
        )
    samples, sr = _kokoro.create(text, voice=kokoro_voice(voice), speed=speed, lang=lang)
    assert sr == SR, sr
    return samples.astype(np.float32)


def kokoro_voice(spec: str):
    """'af_heart' or a blend like 'af_heart:0.6+af_bella:0.4' (a unique channel voice)."""
    if "+" not in spec and ":" not in spec:
        return spec
    parts = []
    for item in spec.split("+"):
        name, _, w = item.partition(":")
        parts.append((name.strip(), float(w or 1)))
    total = sum(w for _, w in parts) or 1.0
    return sum(_kokoro.get_voice_style(n) * (w / total) for n, w in parts)


def apply_lexicon(text: str, lexicon: dict) -> str:
    """Pronunciation fixes for TTS only (captions keep the script's spelling)."""
    for k, v in (lexicon or {}).items():
        text = re.sub(rf"(?<![\w]){re.escape(k)}(?![\w])", v, text, flags=re.IGNORECASE)
    return text


def load_recording(path: Path) -> np.ndarray:
    """A scene recorded by the user in the app (any format ffmpeg reads) -> mono 24 kHz, edges trimmed."""
    with tempfile.TemporaryDirectory() as td:
        out = Path(td) / "r.wav"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(path), "-ac", "1", "-ar", str(SR),
             "-af", "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,"
                    "silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.08,areverse,"
                    "highpass=f=70,afftdn=nf=-25,loudnorm=I=-18:TP=-2",
             str(out)],
            check=True,
        )
        samples, _ = sf.read(out, dtype="float32")
    return samples


def edge_say(text: str, voice: str, speed: float) -> tuple[np.ndarray, list[dict]]:
    """edge-tts: returns audio + word timings straight from the service."""
    import edge_tts

    rate = f"{round((speed - 1) * 100):+d}%"

    async def run():
        com = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
        audio = bytearray()
        words = []
        async for chunk in com.stream():
            if chunk["type"] == "audio":
                audio.extend(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                s = chunk["offset"] / 1e7
                words.append({"w": chunk["text"], "s": s, "e": s + chunk["duration"] / 1e7})
        return bytes(audio), words

    mp3, words = asyncio.run(run())
    with tempfile.TemporaryDirectory() as td:
        src, dst = Path(td) / "a.mp3", Path(td) / "a.wav"
        src.write_bytes(mp3)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(src), "-ac", "1", "-ar", str(SR), str(dst)],
            check=True,
        )
        samples, _ = sf.read(dst, dtype="float32")
    return samples, words


# ---------------------------------------------------------------- ElevenLabs (optional, paid)

EL_API = "https://api.elevenlabs.io"
EL_NO_SPEED = {"eleven_v4", "eleven_v4_turbo", "eleven_v3", "eleven_v3_conversational"}  # time-stretched instead
EL_STYLE = {"eleven_multilingual_v2"}  # models that accept style + speaker boost
EL_HALF = {"eleven_flash_v2_5", "eleven_turbo_v2_5", "eleven_v4_turbo", "eleven_v3_conversational", "eleven_flash_v2", "eleven_turbo_v2"}
_el_key: str | None = None


def el_key() -> str:
    """ELEVENLABS_API_KEY, else the key saved in the app (DPAPI secret store, read through Node)."""
    global _el_key
    if _el_key:
        return _el_key
    key = os.environ.get("ELEVENLABS_API_KEY", "").strip()
    if not key:
        mod = json.dumps((ROOT / "app" / "lib" / "secrets.mjs").as_uri())
        helper = f"import {{getSecret}} from {mod}; process.stdout.write(getSecret('elevenlabs')?.apiKey || '')"
        r = subprocess.run(["node", "--input-type=module", "-e", helper], capture_output=True, text=True, cwd=ROOT)
        key = r.stdout.strip()
    if not key:
        sys.exit("ElevenLabs is not connected: add your API key in the app (Accounts -> ElevenLabs) or set ELEVENLABS_API_KEY.")
    _el_key = key
    return key


def el_request(path: str, body: dict | None = None) -> dict:
    data = json.dumps(body).encode("utf-8") if body is not None else None
    for attempt in range(5):
        req = urllib.request.Request(
            EL_API + path, data=data, method="POST" if data else "GET",
            headers={"xi-api-key": el_key(), "content-type": "application/json", "accept": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                detail = json.loads(raw).get("detail", raw)
            except ValueError:
                detail = raw
            msg = detail.get("message", raw) if isinstance(detail, dict) else str(detail)
            status = detail.get("status", "") if isinstance(detail, dict) else ""
            if e.code in (429, 500, 502, 503, 504) and status != "quota_exceeded" and attempt < 4:
                time.sleep(2 * 2 ** attempt)
                continue
            sys.exit(f"ElevenLabs error {e.code}{' (' + status + ')' if status else ''}: {msg}")
        except urllib.error.URLError as e:
            if attempt < 4:
                time.sleep(2 * 2 ** attempt)
                continue
            sys.exit(f"ElevenLabs unreachable: {e.reason}")
    raise AssertionError("unreachable")


def el_settings(voice: dict) -> dict:
    """Model + voice settings: the story's voice block overrides Settings (voice.elevenlabs)."""
    d = {**CONFIG.get("voice", {}).get("elevenlabs", {}),
         **{k: v for k, v in voice.items() if k in ("model", "stability", "similarity", "style", "speakerBoost")}}
    return {
        "model": str(d.get("model") or "eleven_multilingual_v2"),
        "stability": float(d.get("stability", 0.45)),
        "similarity": float(d.get("similarity", 0.8)),
        "style": float(d.get("style", 0.0)),
        "speakerBoost": bool(d.get("speakerBoost", True)),
    }


def el_voice_id(name: str) -> str:
    return name.split(":", 1)[1] if name.startswith("el:") else name


def atempo(samples: np.ndarray, factor: float) -> np.ndarray:
    """Pitch-preserving speed change."""
    with tempfile.TemporaryDirectory() as td:
        a, b = Path(td) / "a.wav", Path(td) / "b.wav"
        sf.write(a, samples, SR)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(a), "-af", f"atempo={factor:.4f}",
                        "-ac", "1", "-ar", str(SR), str(b)], check=True)
        out, _ = sf.read(b, dtype="float32")
    return out


def el_words(al: dict) -> list[dict]:
    """Character alignment -> word timings (words are whitespace-separated runs)."""
    words: list[dict] = []
    cur, s0, e0 = "", 0.0, 0.0
    for c, a, b in zip(al.get("characters") or [], al.get("character_start_times_seconds") or [],
                       al.get("character_end_times_seconds") or []):
        if c.isspace():
            if cur:
                words.append({"w": cur, "s": s0, "e": e0})
                cur = ""
            continue
        if not cur:
            s0 = a
        cur += c
        e0 = b
    if cur:
        words.append({"w": cur, "s": s0, "e": e0})
    return words


def eleven_say(text: str, voice_id: str, speed: float, s: dict, prev: str = "", nxt: str = "") -> tuple[np.ndarray, list[dict]]:
    """ElevenLabs with-timestamps: 24 kHz PCM + exact word timings, no whisper needed."""
    model = s["model"]
    vs: dict = {"stability": s["stability"], "similarity_boost": s["similarity"]}
    native = model not in EL_NO_SPEED
    if native:
        vs["speed"] = round(max(0.7, min(1.2, speed)), 3)
    if model in EL_STYLE:
        vs["style"] = s["style"]
        vs["use_speaker_boost"] = s["speakerBoost"]
    body: dict = {"text": text, "model_id": model, "voice_settings": vs}
    if prev:
        body["previous_text"] = prev[-400:]  # continuity across scenes
    if nxt:
        body["next_text"] = nxt[:400]
    d = el_request(f"/v1/text-to-speech/{voice_id}/with-timestamps?output_format=pcm_24000", body)
    samples = np.frombuffer(base64.b64decode(d["audio_base64"]), dtype="<i2").astype(np.float32) / 32768.0
    words = el_words(d.get("alignment") or d.get("normalized_alignment") or {})
    stretch = speed / vs["speed"] if native else speed
    if abs(stretch - 1) > 0.01:
        samples = atempo(samples, stretch)
        words = [{"w": w["w"], "s": w["s"] / stretch, "e": w["e"] / stretch} for w in words]
    dur = len(samples) / SR
    return samples, [{**w, "e": min(w["e"], dur)} for w in words]


def el_preflight(chars: int, model: str) -> None:
    """Stop before spending anything if this month's credits can't cover the narration."""
    need = int(chars * (0.5 if model in EL_HALF else 1.0))
    try:
        sub = el_request("/v1/user/subscription")
    except SystemExit:
        return  # key may lack "User: read"; ElevenLabs will refuse with quota_exceeded if needed
    left = int(sub.get("character_limit", 0)) - int(sub.get("character_count", 0))
    print(f"  ElevenLabs: ~{need} credits needed, {left} left this month")
    if need > left:
        reset = time.strftime("%d %b", time.localtime(sub.get("next_character_count_reset_unix") or time.time()))
        sys.exit(f"Not enough ElevenLabs credits: this voice-over needs ~{need}, {left} left (resets {reset}). "
                 "Pick a free voice (Kokoro) for this video, or top up on elevenlabs.io.")


# ---------------------------------------------------------------- word timing

def whisper_words(samples: np.ndarray) -> list[dict]:
    """Word timings from whisper.cpp (English model already on this PC)."""
    if (not shutil.which(WHISPER_BIN) and not Path(WHISPER_BIN).exists()) or not Path(WHISPER_MODEL_EN).exists():
        print("  (whisper.cpp not found: caption timing will be estimated)")
        return []
    with tempfile.TemporaryDirectory() as td:
        wav16 = Path(td) / "a16.wav"
        tmp24 = Path(td) / "a24.wav"
        sf.write(tmp24, samples, SR)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(tmp24), "-ac", "1", "-ar", "16000",
             "-c:a", "pcm_s16le", str(wav16)],
            check=True,
        )
        out = Path(td) / "w"
        subprocess.run(
            [WHISPER_BIN, "-m", WHISPER_MODEL_EN, "-f", str(wav16), "-ml", "1", "-sow",
             "-oj", "-of", str(out), "-np", "-t", "4"],
            check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
        )
        data = json.loads((out.with_suffix(".json")).read_text(encoding="utf-8"))
    words = []
    for seg in data.get("transcription", []):
        t = seg["text"].strip()
        if not t:
            continue
        words.append({"w": t, "s": seg["offsets"]["from"] / 1000, "e": seg["offsets"]["to"] / 1000})
    return words


def align(script: list[str], heard: list[dict], total: float) -> list[dict]:
    """Give every *script* word a time, using what the recogniser heard.

    Matched words copy the recogniser's time. Unmatched runs are spread evenly
    between their matched neighbours, so spelling always comes from the script.
    """
    out: list[dict | None] = [None] * len(script)
    if heard:
        a = [norm(w) for w in script]
        b = [norm(h["w"]) for h in heard]
        sm = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
        for blk in sm.get_matching_blocks():
            for k in range(blk.size):
                h = heard[blk.b + k]
                out[blk.a + k] = {"w": script[blk.a + k], "s": h["s"], "e": h["e"]}

    # fill the gaps by character length between known anchors
    i = 0
    n = len(script)
    while i < n:
        if out[i] is not None:
            i += 1
            continue
        j = i
        while j < n and out[j] is None:
            j += 1
        start = out[i - 1]["e"] if i > 0 else 0.0
        end = out[j]["s"] if j < n else total
        if end <= start:
            end = start + 0.05 * (j - i)
        chars = [max(1, len(script[k])) for k in range(i, j)]
        tot = sum(chars)
        t = start
        for k, c in zip(range(i, j), chars):
            d = (end - start) * c / tot
            out[k] = {"w": script[k], "s": t, "e": t + d}
            t += d
        i = j
    # make sure times only move forward
    last = 0.0
    for w in out:
        w["s"] = max(w["s"], last)
        w["e"] = max(w["e"], w["s"] + 0.04)
        last = w["s"]
    return out  # type: ignore[return-value]


# ---------------------------------------------------------------- main

def kokoro_lang(lang: str) -> str:
    if lang.startswith("hi"):
        return "hi"
    if lang in ("en-gb", "en-uk"):
        return "en-gb"
    return "en-us"


def speak(text: str, engine: str, vname: str, speed: float, lang: str,
          el: dict | None = None, prev: str = "", nxt: str = "") -> tuple[np.ndarray, list[dict]]:
    """Returns (samples, heard words) for one piece of text."""
    if engine == "edge":
        return edge_say(text, vname, speed)
    if engine == "elevenlabs":
        return eleven_say(text, el_voice_id(vname), speed, el or el_settings({}), prev, nxt)
    samples = kokoro_say(text, vname, speed, kokoro_lang(lang))
    return samples, (whisper_words(samples) if lang.startswith("en") else [])


def sample(voice: str, engine: str, lang: str) -> None:
    """Short demo clip for the voice picker: out/samples/<voice>.wav"""
    out = ROOT / "out" / "samples" / (re.sub(r"[^A-Za-z0-9_.-]", "_", voice) + ".wav")
    out.parent.mkdir(parents=True, exist_ok=True)
    text = (
        "नमस्ते! ये आपकी अगली वीडियो की आवाज़ हो सकती है।"
        if lang.startswith("hi")
        else "Hi! This could be the voice of your next video."
    )
    if engine == "edge":
        samples, _ = edge_say(text, voice, 1.0)
    elif engine == "elevenlabs":
        samples, _ = eleven_say(text, el_voice_id(voice), 1.0, el_settings({}))
    else:
        samples = kokoro_say(text, voice, 1.0, kokoro_lang(lang))
    sf.write(out, samples, SR, subtype="PCM_16")
    print(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("slug", nargs="?")
    ap.add_argument("--force", action="store_true", help="re-voice every scene")
    ap.add_argument("--sample", metavar="VOICE", help="only render a short demo of VOICE")
    ap.add_argument("--engine", default="kokoro")
    ap.add_argument("--lang", default="en-us")
    args = ap.parse_args()

    if args.sample:
        return sample(args.sample, args.engine, args.lang)
    if not args.slug:
        ap.error("slug is required")

    story_dir = ROOT / "src" / "stories" / args.slug
    story = json.loads((story_dir / "story.json").read_text(encoding="utf-8"))
    voice = story.get("voice", {})
    engine = voice.get("engine", "kokoro")
    vname = voice.get("name", "af_heart")
    speed = float(voice.get("speed", 1.0))
    lang = story.get("lang", "en-us")
    lead_in = float(story.get("leadIn", 0.3))
    gap = float(story.get("gap", 0.35))
    tail = float(story.get("tail", 1.2))

    pub = ROOT / "public" / "stories" / args.slug
    cache = pub / "scenes"
    cache.mkdir(parents=True, exist_ok=True)

    pieces: list[np.ndarray] = [np.zeros(int(lead_in * SR), np.float32)]
    t = lead_in
    scenes_out = []
    lexicon = {**CONFIG.get("voice", {}).get("lexicon", {}), **story.get("lexicon", {})}
    el = el_settings(voice) if engine == "elevenlabs" else None
    rec_dir = pub / "recorded"
    scenes = story["scenes"]
    spoken = [apply_lexicon(sc["say"].strip(), lexicon) for sc in scenes]

    # work out which scenes need new audio (cache key = everything that changes the sound)
    plan = []
    for idx, sc in enumerate(scenes):
        text = sc["say"].strip()
        sc_speed = float(sc.get("speed", speed))
        rec = next(iter(sorted(rec_dir.glob(f"{sc['id']}.*"))), None) if rec_dir.exists() else None
        rec_tag = f"rec:{rec.name}:{rec.stat().st_mtime_ns}" if rec else ""
        el_tag = f"|{json.dumps(el, sort_keys=True)}" if el else ""
        key = hashlib.sha1(f"{engine}|{vname}|{sc_speed}|{lang}|{text}|{json.dumps(lexicon, sort_keys=True)}|{rec_tag}{el_tag}".encode()).hexdigest()[:12]
        wav = cache / f"{idx:02d}-{sc['id']}-{key}.wav"
        fresh = args.force or not (wav.exists() and wav.with_suffix(".json").exists())
        plan.append((idx, sc, text, sc_speed, rec, wav, fresh))
    if el:
        chars = sum(len(spoken[idx]) for idx, _, _, _, rec, _, fresh in plan if fresh and not rec)
        if chars:
            el_preflight(chars, el["model"])

    el_chars = 0
    for idx, sc, text, sc_speed, rec, wav, fresh in plan:
        meta = wav.with_suffix(".json")
        if not fresh:
            samples, _ = sf.read(wav, dtype="float32")
            words = json.loads(meta.read_text(encoding="utf-8"))
            print(f"  [cache] {sc['id']}")
        else:
            if rec:
                print(f"  [recorded] {sc['id']}: {rec.name}")
                samples = load_recording(rec)
                heard = whisper_words(samples) if lang.startswith("en") else []
            else:
                print(f"  [voice] {sc['id']}: {text[:60]}")
                prev = " ".join(spoken[max(0, idx - 2):idx])
                nxt = spoken[idx + 1] if idx + 1 < len(spoken) else ""
                samples, heard = speak(spoken[idx], engine, vname, sc_speed, lang, el, prev, nxt)
                if el:
                    el_chars += len(spoken[idx])
            dur = len(samples) / SR
            words = align(script_words(text), heard, dur)
            for old in cache.glob(f"{idx:02d}-{sc['id']}-*"):
                old.unlink()
            sf.write(wav, samples, SR)
            meta.write_text(json.dumps(words), encoding="utf-8")

        dur = len(samples) / SR
        hold = float(sc.get("hold", 0.0))  # extra silent seconds after this scene
        start = t
        audio_end = t + dur
        is_last = idx == len(scenes) - 1
        end = audio_end + hold + (tail if is_last else gap)
        scenes_out.append({
            "id": sc["id"],
            "start": round(start if idx else 0.0, 3),
            "voiceStart": round(start, 3),
            "end": round(end, 3),
            "text": text,
            "words": [{"w": w["w"], "s": round(start + w["s"], 3), "e": round(start + w["e"], 3)} for w in words],
        })
        pieces.append(samples)
        pieces.append(np.zeros(int((end - audio_end) * SR), np.float32))
        t = end

    full = np.concatenate(pieces)
    # gentle peak normalise; final loudness is fixed in the render step
    peak = float(np.max(np.abs(full))) or 1.0
    full = full * min(1.0, 0.89 / peak)
    sf.write(pub / "narration.wav", full, SR, subtype="PCM_16")

    fps = int(story.get("fps", 30))
    timeline = {
        "slug": args.slug,
        "title": story.get("title", args.slug),
        "fps": fps,
        "duration": round(t, 3),
        "durationInFrames": int(np.ceil(t * fps)),
        "audio": f"stories/{args.slug}/narration.wav",
        "scenes": scenes_out,
    }
    (story_dir / "timeline.json").write_text(json.dumps(timeline, indent=1, ensure_ascii=False), encoding="utf-8")
    if el_chars:
        print(f"  ElevenLabs: {el_chars} characters sent ({el['model']})")
    print(f"done: {t:.1f}s, {len(scenes_out)} scenes -> {story_dir / 'timeline.json'}")


if __name__ == "__main__":
    sys.exit(main())
