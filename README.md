<div align="center">

<img src="app/web/favicon.svg" width="72" alt="" />

# Animated Shorts

**Turn an idea into a code-animated YouTube Short. Claude writes it, your PC voices and renders it.**

Script → local voiceover → animation code → word-synced captions → 1080×1920 MP4.
Every frame is drawn by React code in [Remotion](https://remotion.dev). There is no AI video generation and no stock footage.

[![CI](https://github.com/aaditya3301/animated-shorts/actions/workflows/ci.yml/badge.svg)](https://github.com/aaditya3301/animated-shorts/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Remotion 4](https://img.shields.io/badge/Remotion-4.x-0b84f3.svg)
![Claude Code skill](https://img.shields.io/badge/Claude%20Code-skill%20%2B%20plugin-d97757.svg)

<img src="docs/assets/frames.jpg" width="860" alt="Frames from the example video, The 2-Minute Rule" />

</div>

## Why

Short animated explainers (a stick-figure character, a life hack, a tiny story, captions popping word by word) perform well on Shorts, and they are surprisingly well suited to code. This repo packages the whole pipeline:

- **A desktop-style web app.** Type an idea, press *Generate*, watch progress live, then preview, revise and download.
- **A Claude Code skill and plugin** that teaches Claude to script, animate, check and render these videos.
- **A reusable animation library**: a posable character with expressions, flat SVG props, kinetic text, captions and sound effects.
- **Local and free to run.** Voices come from Kokoro (offline) or edge-tts (Hindi). Sound effects and music are synthesised, so there is no Content ID risk. Rendering runs on CPU.

## Features

| | |
|---|---|
| 🎬 **One-click generation** | Idea, format (story, life hack, explainer, build, myth vs fact), language, voice and length → finished MP4 |
| ✍️ **Revisions in plain English** | "Make the hook faster and add a phone ringing in scene 2": Claude edits, then it re-renders |
| 🗣️ **Voices** | 8 English voices (Kokoro, offline) and 4 Hindi voices (edge-tts online, or Kokoro offline), each with a preview button |
| 💬 **Word-synced captions** | whisper.cpp alignment snapped to the script's spelling; animation beats trigger on spoken words |
| 🔊 **Built-in sound** | Pop, tick, whoosh, thud, stamp, typing and success effects, plus a music bed, all generated in code |
| 📊 **Usage tracking** | Tokens and API-equivalent cost per video and in total |
| 🔒 **Safe by default** | Binds to `127.0.0.1`, rejects cross-site requests, Claude limited to the repo's files plus typecheck and preview |
| 🇮🇳 **Hindi / Hinglish** | Devanagari-capable font (Baloo 2) and Hindi voices end to end |

## Quick start

**Requirements:**
- Node.js 20+
- Python 3.10+
- ffmpeg on your PATH
- [Claude Code](https://docs.claude.com/en/docs/claude-code), logged in with a Pro or Max plan or an API key

```bash
git clone https://github.com/aaditya3301/animated-shorts.git
cd animated-shorts
npm install
npm start
```

`npm start` runs first-time setup automatically: it creates a Python virtualenv, downloads the Kokoro voice model (~350 MB) and synthesises the sound effects. Then it opens the app at **http://127.0.0.1:4321**.

> **Optional:** install [whisper.cpp](https://github.com/ggerganov/whisper.cpp) for exact caption timing; without it, timings are estimated. Install the official Remotion agent skills with `npx skills add remotion-dev/skills` for deeper Remotion knowledge.

## The app

<img src="docs/assets/app-library.jpg" width="860" alt="Library view" />

| Page | What you can do |
|---|---|
| **Library** | Every video with its poster, status and length. Search, then open one to play, download, re-render, re-record the voice, preview frames, open it in Remotion Studio, show its files or delete it. |
| **New video** | Describe the idea and choose format, language, voice (with preview), length and an optional character name. |
| **Activity** | Every job with its live step tracker and streaming log. Cancel anytime. |
| **Settings** | System checks with fix hints, default voices and speed, render quality, whisper.cpp paths. |

<img src="docs/assets/app-video.jpg" width="860" alt="Video detail view" />

## How it works

```
 idea ──► Claude Sonnet ──► story.json ──► voice.py ──► timeline.json + narration.wav
          (script)          scenes+visuals  Kokoro/edge   word timings
                                            + whisper.cpp
                                                 │
            Claude Sonnet ◄──────────────────────┘
            (animate: writes Story.tsx with src/lib, runs typecheck,
             renders preview frames and fixes what it sees)
                                                 │
                                   Remotion render ──► ffmpeg −14 LUFS ──► out/<slug>.mp4
```

Each writing step runs `claude -p --model sonnet` headless with a tight tool allow-list, no MCP servers and no web access. Voice, rendering and mastering are plain local commands. Jobs run one at a time, because rendering is CPU-heavy.

## Use it as a Claude Code skill

Install the plugin:

```text
/plugin marketplace add aaditya3301/animated-shorts
/plugin install animated-shorts@animated-shorts
```

or add just the skill with `npx skills add aaditya3301/animated-shorts`. Then ask Claude Code something like:

> *make an animated short about why you shouldn't check your phone first thing in the morning*

The skill ([`skills/animated-shorts/SKILL.md`](skills/animated-shorts/SKILL.md)) walks Claude through script → voice → animate → check → render. It sets up a workspace first if you aren't in one.

## Command line

| Command | What it does |
|---|---|
| `npm start` | Run the web app (`-- --port 5000 --no-open` to customise) |
| `npm run setup` | One-time setup (safe to re-run) |
| `npm run voice -- <slug>` | Record narration and word timings for a story |
| `npm run stills -- <slug>` | Render one preview frame per scene plus a contact sheet |
| `npm run make -- <slug>` | Voice, render and master to `out/<slug>.mp4` (add `--skip-voice` or `--revoice`) |
| `npm run studio` | Open Remotion Studio for live, frame-accurate preview |
| `npm run typecheck` | Regenerate the story registry and typecheck |

## Project structure

```
animated-shorts/
├── app/                    local web app (Node built-ins, no framework, no build step)
│   ├── server.mjs          HTTP API, job queue, live events (SSE)
│   ├── lib/                jobs, Claude runner, story store
│   └── web/                index.html, app.js, styles.css
├── skills/animated-shorts/ the Claude Code skill (SKILL.md + references/)
├── .claude-plugin/         plugin + marketplace manifests
├── src/
│   ├── lib/                animation library: Character, props, text, captions, shell, motion
│   └── stories/<slug>/     one folder per video: story.json, timeline.json, Story.tsx
├── scripts/                setup, voice.py, sounds.py, stills, make, config
├── public/                 sfx, music, narration audio
├── docs/                   research notes, screenshots
└── shorts.config.json      defaults (override in shorts.config.local.json or the app's Settings)
```

## Configuration

`shorts.config.json` holds the defaults. Your overrides go in `shorts.config.local.json` (git-ignored), which the Settings page writes for you.

| Key | Default | Meaning |
|---|---|---|
| `claude.model` | `sonnet` | Model for all writing steps |
| `claude.bin` | `claude` | Claude Code CLI command or path |
| `voice.en` / `voice.hi` | `af_heart` / `hi-IN-SwaraNeural` | Default voice per language |
| `whisper.bin`, `whisper.model` | `whisper-cli`, `models/ggml-base.en.bin` | Caption alignment (optional) |
| `render.concurrency`, `render.crf` | auto, 18 | Render speed and quality |
| `app.port` | 4321 | Web app port |

## Cost

Voice, captions, music and rendering are free and local. Only the writing steps use Claude.

One measured run (*The Night-Before Trick*, 46 s, Claude Sonnet, Dec 2026):

| Step | Written | Read (mostly prompt cache) | Turns |
|---|---|---|---|
| Script | 2.1k tokens | 146k | 5 |
| Animate + self-check | 20.4k tokens | 1.47M | 38 |
| **Total** | **22.5k** | **1.6M** | **43**, about **$0.83** at Sonnet API prices |

On a Pro or Max plan, this counts toward your usage limits instead of costing money. The app shows exact numbers per video.

## Good to know

- **YouTube monetisation.** YouTube's *inauthentic content* policy (2025-26) demonetises templated, mass-produced videos. Reuse the components, but give every video its own story and point of view.
- **Remotion licence.** Remotion is free for individuals and companies of up to 3 people. Larger companies need a [company licence](https://www.remotion.dev/license). This project stays on Remotion 4.x.
- **edge-tts** uses Microsoft Edge's online read-aloud service. It is unofficial and may change; the offline Kokoro Hindi voices are the fallback.
- **Rendering speed.** A 45 s video renders in ~2-5 min on a 6-core laptop CPU. No GPU is needed.

## Roadmap

- [ ] YouTube upload (OAuth) with title, description and schedule
- [ ] Preset-scene mode (script-only generation, very low token use)
- [ ] More characters, props and backgrounds; per-channel visual themes
- [ ] Batch generation from a list of ideas

## Contributing

PRs are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md). Research notes behind the stack choices are in [docs/research.md](docs/research.md).

## License

[MIT](LICENSE). Voices: Kokoro-82M (Apache-2.0). Font: Baloo 2 (OFL). Remotion has [its own licence](https://www.remotion.dev/license).
