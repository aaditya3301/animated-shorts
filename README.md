<div align="center">

<img src="app/web/favicon.svg" width="72" alt="" />

# Animated Shorts

**From idea to posted, measured and improved: code-animated YouTube Shorts and Instagram Reels made with Claude.**

Research → hooks → script → local voiceover → animation code → word-synced captions → QA → schedule → post → analytics → fix flops.
Every frame is drawn by React code in [Remotion](https://remotion.dev). There is no AI video generation and no stock footage.

[![CI](https://github.com/aaditya3301/animated-shorts/actions/workflows/ci.yml/badge.svg)](https://github.com/aaditya3301/animated-shorts/actions/workflows/ci.yml)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![Remotion 4](https://img.shields.io/badge/Remotion-4.x-0b84f3.svg)
![Claude Code skill](https://img.shields.io/badge/Claude%20Code-skill%20%2B%20plugin-d97757.svg)

<img src="docs/assets/frames.jpg" width="860" alt="Frames from the example videos" />

</div>

## What it does

| Stage | What happens |
|---|---|
| 🔎 **Research** | **Audience research:** problems, frustrations, questions and the audience's own phrases, scored. **Outlier discovery:** YouTube Shorts that beat their channel by ×N. **Reference breakdowns:** hook formula, beats, pacing, mechanic. |
| 💡 **Ideas** | An inbox of ideas, each with a hook test and CTR, retention, payoff and wow scores, built from your research and references. |
| ✍️ **Script** | 10 hooks across 21 named formulas, ranked. A three-layer hook (spoken line + on-screen text + first frame). Story formulas, a humanizer pass and an automatic lint that catches AI-isms, bait, slow hooks, missing re-hooks and pacing problems. |
| 🎨 **Animate** | Themes (paper, blueprint mint, night glow), 4 caption styles, camera grammar (creep, punch-ins, kicks, flash), a 12-character cast with 18 poses and 14 faces, a motion-graphics kit (charts, stat cards, phone UI, chat cards, calendar) and 22+ props. |
| 🗣️ **Voice** | **ElevenLabs** (optional, your API key): studio-quality English and Hindi voices with exact word timings and a credit meter. Free fallback: Kokoro (offline, English) with voice blends for a unique channel voice, and edge-tts for Hindi. A pronunciation lexicon. **Record your own voice per scene** in the browser. |
| ✅ **QA** | Loudness at −14 LUFS with a true-peak limiter, frozen-frame and black-frame detection, contact sheets, first-frame thumbnail. |
| 📤 **Publish** | You approve each video, then it's scheduled into per-channel time slots. YouTube is scheduled with `publishAt`, so it posts even if your PC is off. Instagram Reels support **trial reels** (shown to non-followers first) and the AI label. |
| 📈 **Learn** | Analytics sync: retention curve, average viewed, skip rate, shares, saves, non-follower reach. Each post is compared with your own baseline, and an ordered **flop diagnosis** (originality → hook → body → legibility → sends) leads to a one-click **"make a fixed version"**. |
| 🤖 **Automate** | **Autopilot** makes videos overnight from your top ideas and waits for your approval. **Comment keyword → DM** on Instagram. |

All writing steps run on **Claude Sonnet** through your Claude Code login. Rendering and QA run locally for free. The voice is free and local with Kokoro, or uses your ElevenLabs credits.

## Quick start

**Requirements:**
- Node.js 20+
- Python 3.10+
- ffmpeg on your PATH
- [Claude Code](https://docs.claude.com/en/docs/claude-code), logged in
- Optional: [yt-dlp](https://github.com/yt-dlp/yt-dlp) for Discover, and [whisper.cpp](https://github.com/ggerganov/whisper.cpp) for exact caption timing

```bash
git clone https://github.com/aaditya3301/animated-shorts.git
cd animated-shorts
npm install
npm start          # first run: Python venv, voice model (~350 MB), sounds → opens http://127.0.0.1:4321
```

To test the whole flow, posting included, without touching your accounts, run `npm run start:dry`.

## Daily flow

1. **Open a brand → Generate** (how many). Each video takes the best idea in the inbox; new ideas are made automatically only when it runs out.
2. **Library**: watch each video, ask for changes if needed.
3. **Publish tab → Approve & schedule**. YouTube is uploaded at once and goes public at its slot even if your PC is off.

## The app

<img src="docs/assets/app-library.jpg" width="860" alt="Library" />

| Page | Purpose |
|---|---|
| **Overview** | All brands at a glance: how many YouTube and Instagram accounts are connected, views per day, top videos, the pipeline (ideas → being made → ready → scheduled), what's coming up, and a card per brand with a Generate button |
| **Brand page** | One brand = one YouTube channel + one Instagram account. Connect both, generate videos, approve them, see its schedule, posts and views |
| **New video** | Choose idea, channel, format (8 formulas), language, voice with preview, length and an optional reference |
| **Library → video** | Play and download. Tabs: **Overview** (look, QA, script lint, usage), **Script & voice** (hook batch, record each line yourself), **Publish** (titles, captions, trial reel, schedule), **Ask for changes** |
| **Ideas** | Audience research and a scored idea inbox, with one-click "Make video" |
| **Discover** | Outlier search by hashtag, Short breakdowns, and "make one like this" |
| **Publish** | Approval queue, upcoming posts by day, history |
| **Performance** | Metrics against your baseline, the diagnosis, "make a fixed version", "more like this", and the DM log |
| **Brand settings** | Per brand: niche, audience, tone, pillars, banned phrases, theme, captions, cast, voice, posting slots, autopilot and DM rules |
| **Connections** | Every brand's YouTube and Instagram status, the shared Google OAuth client, and ElevenLabs |
| **Settings** | System checks, voices, lexicon, render quality, whisper paths, dry run |

<img src="docs/assets/app-video.jpg" width="860" alt="Video page: hook batch" />

<img src="docs/assets/app-ideas.jpg" width="860" alt="Ideas: research-backed, scored idea inbox" />

## Connecting accounts

Tokens are encrypted with Windows DPAPI under `%APPDATA%\animated-shorts\secrets`. They never touch the repo.

**YouTube** (your own Google Cloud project, free):
1. Create a project and enable **YouTube Data API v3** and **YouTube Analytics API**.
2. Set up the OAuth consent screen: user type External (or Personal), add yourself as a test user, then **Publish app → In production**. Otherwise tokens expire every 7 days.
3. Create credentials → OAuth client ID → **Desktop app**, and download the JSON.
4. In the app: Connections → paste the JSON → Save. Then open each brand and click **Connect YouTube**; one Google account can own several channels, so pick the brand's channel.

**Instagram** (Professional account: Creator or Business):
1. On [Meta for Developers](https://developers.facebook.com/apps), create a **Business** app and add the **Instagram** product.
2. Go to *API setup with Instagram business login*, add your account and **generate a token**.
3. In the app: open the brand → paste the token under Instagram. It refreshes itself automatically before its 60-day expiry. Repeat for each brand's account.

**ElevenLabs** (optional, for better voices):
1. On [elevenlabs.io → API keys](https://elevenlabs.io/app/settings/api-keys), create a key with **Text to Speech**, **Voices: read** and **User: read** (for the credit meter).
2. In the app: Accounts → paste the key. Your ElevenLabs voices appear first (★) in every voice picker; pick the default voice and model in Settings.
3. You can switch any existing video to a new voice on its Overview tab, then re-render.

Posting a Reel needs a public video URL for about a minute. The app opens a temporary Cloudflare quick tunnel that serves **only that one file**, then closes it.

## Use it as a Claude Code skill

```text
/plugin marketplace add aaditya3301/animated-shorts
/plugin install animated-shorts@animated-shorts
```

You can also run `npx skills add aaditya3301/animated-shorts`. The skill ([`skills/animated-shorts/SKILL.md`](skills/animated-shorts/SKILL.md)) and its references cover hooks, story formulas, humanizer, packaging, research, performance, components and production rules.

## Command line

| Command | What it does |
|---|---|
| `npm start` / `npm run start:dry` | Run the app (`-- --port 5000 --no-open`) |
| `npm run setup` | One-time setup (safe to re-run) |
| `npm run voice -- <slug>` | Narration + word timings |
| `npm run lint -- <slug>` | Script checks |
| `npm run stills -- <slug>` | Preview frame per scene + contact sheet |
| `npm run make -- <slug>` | Voice → render → master → QA (`--skip-voice`, `--revoice`) |
| `npm run qa -- <slug>` | QA a rendered video |
| `npm run brand -- "Channel name"` | Channel profile picture (800×800) and banner (2048×1152) from the app's own characters (`--tagline`, `--theme`, `--left`, `--right`) |
| `npm run studio` | Remotion Studio |
| `npm test` | Platform connector tests (offline) |

## Project structure

```
app/
  server.mjs, boot.mjs        HTTP API + scheduler + analytics + automations (Node built-ins only)
  lib/                        jobs, claude prompts, channels, discover, publish, analytics, automations,
                              platforms/{youtube,instagram}.mjs, tunnel, secrets (DPAPI)
  web/                        UI: app.js + js/{core,make,grow,setup}.js, styles.css (no build step)
skills/animated-shorts/       Claude Code skill + references (hooks, formulas, humanizer, packaging, research, performance…)
src/lib/                      animation library: Character, cast, props, ui kit, Camera, captions, themes, Shell
src/stories/<slug>/           story.json · timeline.json · Story.tsx · package.json
scripts/                      setup, voice.py, sounds.py, lint-script, stills, make, qa, config
docs/                         research notes, reel teardown, v0.2 plan, screenshots
```

## Cost

Voice, captions, music, rendering and QA are free and local. Measured Claude Sonnet usage:

| Job | Written | Read (mostly cache) |
|---|---|---|
| Audience research | ~3.4k tokens | ~100k |
| 8–12 ideas | ~3.4k tokens | ~100k |
| A full video (hooks, script, lint, animate, self-check) | ~20–25k tokens | ~1.5M |

On Pro or Max this counts toward your usage limits. The app shows exact numbers per job and per video.

ElevenLabs (optional) bills about one credit per narrated character: roughly 600–900 credits for a 45 s Short on Multilingual v2 or v4, half that on Flash or v4 Turbo. The Starter plan's 40,000 credits a month cover about 45 Shorts. Scenes are cached, so a re-render or a visual change costs nothing; only changed lines are re-voiced. The voice step checks your balance before it spends anything.

## Good to know

- **YouTube's inauthentic-content policy** demonetises templated, mass-produced videos. Every video here has its own story, and each channel has its own visual identity. Keep it that way.
- **AI disclosure:** fully animated cartoons don't need YouTube's "altered or synthetic" flag, and you can turn it on per channel anyway. Instagram's `is_ai_generated` label is on by default.
- **Remotion licence:** free for individuals and companies of up to 3 people ([details](https://www.remotion.dev/license)). This project stays on 4.x.
- **edge-tts** (Hindi voices) is an unofficial endpoint; the offline Kokoro Hindi voices are the fallback.
- **ElevenLabs licence:** the free plan is non-commercial and needs attribution. Use Starter or above for monetised channels.
- **Comment → DM** uses polling and Instagram private replies (one per commenter, within 7 days). Meta may require Advanced Access before you can message commenters who aren't testers; the app shows Meta's error if so.
- **Rendering** takes roughly 2–5 minutes per 45 s video on a laptop CPU. No GPU is needed.

## Credits

The hook, retention, packaging and diagnosis guidance is distilled from [vyralcontent/content-skills](https://github.com/vyralcontent/content-skills) (MIT, © 2026 Vyral). The design study behind v0.2 is in [`docs/analysis/reels-2026-12.md`](docs/analysis/reels-2026-12.md). See [CREDITS.md](CREDITS.md).

## Privacy

The app runs on your computer and the author collects nothing. See the [privacy policy](PRIVACY.md).

## License

[MIT](LICENSE)
