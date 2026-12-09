# Research: code-animated Shorts (2026-12-10)

**Goal:** faceless, code-animated Shorts in the style people make with Claude and Remotion (little storylines, life hacks, explainers, "building something"). They are drawn by code, not AI-generated video. The target is an ordinary laptop: CPU only, no GPU required.

Star counts and dates come from the GitHub API on 2026-12-10.

## Frameworks

| Framework | Status | Licence | Verdict |
|---|---|---|---|
| **Remotion** (React) | 78.6k★, v4.0.549 released 2026-12-07 | Source-available. Free for individuals and companies of up to 3 people; otherwise $25/seat/month. | **Chosen.** Mature, strong caption tooling, and has official Claude agent skills (remotion-dev/skills, 9.1k★, installed in `.claude/skills`). **v5.0 will count contractors and founders toward the headcount**, so stay on 4.x. |
| HyperFrames (HeyGen; HTML + GSAP → MP4) | 97.9k★, created Mar 2026, v0.10.x | Apache-2.0 | Fast-rising and agent-first, with about 450 blocks. Pre-1.0, so the API can change. Worth one benchmark against Remotion later, especially if the team grows (no licence limits). |
| Manim CE | 43.8k★, active | MIT | Only for math or diagram explainers. LaTeX needs MiKTeX. |
| Motion Canvas | last release Dec 2024 | MIT | Stalled. |
| Revideo | slow | MIT | Skip. |
| Theatre.js | dormant since Aug 2024 | Apache-2.0 | Skip. |
| Lottie | — | — | Embed through `@remotion/lottie` when needed. |

## Script → animated-short repos worth borrowing from

- **OpenMontage** (86.6k★, **AGPL-3.0**): agentic "Animated Explainer" pipelines on Remotion or HyperFrames, with offline Piper voice. Take ideas only, because AGPL applies to copied code.
- **digitalsamba/agent-video-toolkit** (formerly claude-code-video-toolkit, MIT): a Claude Code command flow of script → assets → scene review → render. Its voice and image models need cloud GPUs.
- **gyoridavid/short-video-maker** (MIT, archived 2026-12-01): the cleanest Kokoro + whisper.cpp + Remotion reference.
- **remotion-dev/template-tiktok**: captions via whisper.cpp. **template-prompt-to-video** needs OpenAI and ElevenLabs.
- **tsensei/OpenReels** (MIT): word-timestamp karaoke captions.
- Skip **ShortGPT** (stale) and **MoneyPrinterTurbo** (stitches stock footage, which is exactly what YouTube's policy targets).

## What's trending

- Remotion launched its Agent Skills in Jan 2026. After Opus 5.5 (Sep 2026), "100% code" motion videos went viral: history explainers, concept animations, product launches.
- A HyperFrames connector for Claude exists.
- Anthropic's "Claude Motion" is reportedly Team/Enterprise-only *(unverified)*.

## Monetisation risk: read this

YouTube renamed "repetitious content" to **"inauthentic content"** on 2025-07-15 and clarified it on 2026-07-16. It explicitly names as not monetisable:

- "templated storylines… with minimal or no narrative"
- "AI-generated content made with generic or unoriginal templates"

In practice:

- A shared intro or outro is fine.
- Each video needs its own concept, script and point of view.
- Don't clone one template across many channels; give each channel its own visual system (character, palette, props).
- Don't use AI personas posing as experts on health, finance or legal topics.

## Voice (CPU, free)

- **English: Kokoro-82M** (Apache-2.0) through kokoro-onnx. Fast on CPU and good quality. Word timings come from whisper.cpp alignment, snapped back to the script's spelling.
- **Hindi: edge-tts** (hi-IN-SwaraNeural / MadhurNeural). It has the best free Hindi and gives word boundaries (`boundary="WordBoundary"`). It is an unofficial Microsoft endpoint, so it can break.
- **Hindi fallbacks:** Kokoro's Hindi voices (graded C), or Piper (`OHF-Voice/piper1-gpl`, GPL, flat sound).
- Chatterbox-multilingual (MIT) does Hindi but is slow on CPU. F5/IndicF5 need a GPU.

## Assets

- **Icons:** Lucide (ISC) and Tabler (MIT), no attribution needed.
- **Emoji:** Twemoji graphics are CC-BY 4.0 and OpenMoji is CC BY-SA, so both need credit.
- **Lottie:** the LottieFiles Simple License allows commercial use.
- **Music:** the YouTube Audio Library is safest. Pixabay tracks can trigger Content ID claims, so keep the licence certificate.
- **SFX:** Pixabay, or CC0 files from Freesound.
- **This repo** synthesises its own sfx and music (`scripts/sounds.py`), so there is zero claim risk.

## Chosen stack

Claude Code + Remotion 4.x + the official skills, plus a reusable component library (`src/lib`) and one `Story.tsx` per video. Voice is Kokoro (English) or edge-tts (Hindi), with whisper.cpp alignment, synthesised sfx and music, and ffmpeg loudness at -14 LUFS.
