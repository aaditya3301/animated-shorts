---
name: animated-shorts
description: Make code-animated faceless YouTube Shorts (9:16, 30-60 s) — a short storyline, life hack or explainer told with a flat cartoon character, props, kinetic text, a local AI voiceover and word-synced captions, rendered with Remotion. Use when the user asks to make, script, animate, revise or render an animated short/reel/explainer video in an animated-shorts workspace, or to set one up.
---

# Animated Shorts

Every frame of these Shorts is drawn by React code in [Remotion](https://remotion.dev); there is no AI video generation. The voice runs locally (Kokoro for English, edge-tts for Hindi), or through ElevenLabs when the user has connected a key. Captions and animation are synced to the spoken words.

## 0. Make sure you're in a workspace

A workspace has `shorts.config.json`, `src/lib/`, `src/stories/` and `scripts/voice.py`. If the current directory isn't one:

```bash
git clone https://github.com/aaditya3301/animated-shorts && cd animated-shorts
npm install && npm run setup      # Python venv, voice model (~350 MB), sound effects
```

## The pipeline

| Phase | Who | Output |
|---|---|---|
| 1. Script | you | `src/stories/<slug>/story.json` |
| 1b. Lint | `npm run lint -- <slug>` | AI-isms, bait, hook length, re-hook, pacing |
| 2. Voice | `npm run voice -- <slug>` | `public/stories/<slug>/narration.wav` + `src/stories/<slug>/timeline.json` (word timings) |
| 3. Animate | you | `src/stories/<slug>/Story.tsx` |
| 4. Check | `npm run typecheck`, `npm run stills -- <slug>` → Read `out/stills/<slug>/sheet.png` | fixes |
| 5. Render | `npm run make -- <slug> --skip-voice` | `out/<slug>.mp4` (−14 LUFS), poster, QA report (`out/qa/<slug>/`) |
| 6. Publish & learn | app: Publish → Performance | scheduled posts, analytics, flop diagnosis (`references/performance.md`) |

`<slug>` is kebab-case: lowercase letters, digits and dashes only, and it is also the Remotion composition id.

## 1. Script

Read `references/script-writing.md`, `references/hooks.md`, `references/story-formulas.md`, `references/humanizer.md` and `references/packaging.md`. Copy the shape of `src/stories/two-minute-rule/story.json`. If audience research exists (`data/research/<channel>.md`), build on its problems and phrases (`references/research.md`).

Write **10 hooks across at least 3 formulas**, rank them, and put them all in `"hooks"`. The winner becomes scene 1's first sentence, plus `"hookText"` (on-screen text, 3–7 words) and a frame-1 visual. Then write `package.json` (titles, captions, first comment, CTA) following `references/packaging.md`. Run `npm run lint -- <slug>` and fix every error.

- The length is 30-50 s, which is about 90-130 words across 7-10 scenes. Each scene is 1-2 short sentences.
- Scene 1 is the hook and lands within 2 s.
- Every scene needs a concrete `visual` note: what is on screen and which spoken word triggers each change.
- Never reuse another story's plot. YouTube demonetises templated, mass-produced storylines.

## 2. Voice

Run `npm run voice -- <slug>`. Scenes are cached by their text, so after editing one line only that scene is re-voiced. **Never hand-edit `timeline.json`.**

## 3. Animate

Read `references/component-library.md` and `references/production-rules.md`. Use `src/stories/two-minute-rule/Story.tsx` as the complete worked example.

`Story.tsx` must export:

```tsx
export const scenes = { hook: Hook, /* one component per scene id in story.json */ };
export const Story: React.FC<{timeline: Timeline; music?: string}> = ({timeline, music}) => (
  <StoryShell timeline={timeline} scenes={scenes} music={music} musicVolume={0.09} />
);
```

Sync every beat to a word:

```tsx
const frame = useCurrentFrame();
const {cue, cueEnd, len, fps} = useScene();
cue('cup');         // frame (relative to the scene) where "cup." starts; case/punctuation ignored
cue('opened', 1);   // 2nd occurrence
cueEnd('basket');   // frame where it ends
```

Rules:
- All motion comes from `useCurrentFrame()` with `interpolate`, `spring`, or the helpers in `lib/motion.ts`. **CSS transitions and animations don't render.**
- Reuse `src/lib` first. If a story needs a new prop, add it to `src/lib/props.tsx` as a generic flat SVG (7 px `C.ink` outline, centred on 0,0) so later stories can reuse it. Never paste third-party art.
- Give each story its own composition, beats and jokes. Don't reuse another story's scene layouts verbatim.

## 4. Check (required before rendering)

1. Run `npm run typecheck` and fix every error.
2. Run `npm run stills -- <slug>`, then Read `out/stills/<slug>/sheet.png`. It is one tile per scene, near the end of each scene.
3. Fix overlaps, text under the captions band, empty or static-looking frames, and anything unreadable. Two rounds at most, then render.

## 5. Render

Run `npm run make -- <slug> --skip-voice`. It takes ~2-5 min on a laptop CPU. Add `--revoice` (and drop `--skip-voice`) to force fresh narration.

## Revising

When asked for a change, change the smallest thing. Visual-only edits don't need the voice step. If a narration line changes, edit its `say` in `story.json`, re-run the voice step, then re-check that the `cue()` words you use still exist.

## Languages

- English: `"lang": "en-us"`, Kokoro voices such as `af_heart`, `af_bella`, `am_michael`, `am_fenrir`, `bm_george`. With ElevenLabs connected: `{"engine": "elevenlabs", "name": "el:<voice_id>", "model": "eleven_multilingual_v2", "speed": 1.1}`. Keep whatever voice the app passes you; don't switch engines yourself.
- Hindi / Hinglish: `"lang": "hi"` with `{"engine": "edge", "name": "hi-IN-SwaraNeural" | "hi-IN-MadhurNeural"}`. Write in Devanagari and keep English loan-words in Latin script. The Baloo 2 font renders both.
