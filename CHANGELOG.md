# Changelog

## Unreleased

- **Redesign with unslop.** Graphite neutrals that follow the system light/dark mode, the videos' own orange as the one accent (ink text on it), Figtree for the interface and JetBrains Mono for timecodes and figures. Overview: four honest numbers, one views chart with today in orange, Up next with timecode tags, a storyboard strip of real video frames waiting for approval, and brands as quiet rows. No sparkles, glows, uppercase labels or coloured pills; one orange button per page. Fixed: the video Publish tab crashed after accounts became per brand; it now uses the video's brand and leaves unconnected platforms unticked.
- **Brands.** A brand (One More Hack, Paisa Explained, …) is one YouTube channel plus one Instagram account, with its own ideas, videos, schedule and numbers. Each brand has its own YouTube and Instagram login; publishing, first comments, analytics, comment→DM and token refresh all run under the post's brand. The first brand keeps the original secret names, so existing logins keep working.
- **Sidebar in two modes and a cleaner look.** Outside a brand the sidebar shows only Overview, your brands, Connections and Settings; inside a brand it shows that brand's Dashboard, Videos, Ideas, Custom video, Discover, Publish, Performance, Activity and Brand settings, all filtered to that brand. The neon theme was replaced by a calm neutral one that follows your system's light or dark mode. Fixed: the Publish page crashed after the per-brand accounts change.
- **New look and structure.** A dark "command center" theme. Overview shows every brand: connected accounts, views per day, top videos, the pipeline and what's coming up. Each brand has its own page with Generate, YouTube/Instagram connect, approvals, schedule and recent posts. The sidebar lists brands with live connection dots; Library can filter by brand; Accounts became Connections.
- **One-click Generate on Home.** Pick a channel and how many videos (1–6) and click Generate. Each video takes the best-scored idea in the inbox. New ideas (and audience research, once) are made automatically, but only when the inbox is empty. Videos are made one after another, so you can queue several and leave; YouTube posts you approve are uploaded straight away and go public at their slot with the PC off. Autopilot now uses the same step.
- Fix: the first comment on a scheduled YouTube video failed with HTTP 403, because the video is private until its publish time and YouTube refuses comments on private videos. The comment now waits until the video is public (checked every minute), retries on failure, and gives up with a clear log line after 5 failures or 2 hours.
- `npm run brand`: renders a channel profile picture (800×800, bulb with a "+1" badge, readable at 48 px) and a banner (2048×1152, name and tagline inside the safe area, two cast members pointing at the title) in the app's own style. Output goes to `out/brand/<name>/`, with a preview that shows the round crop and the safe area.
- A privacy policy (`PRIVACY.md`) for the Google OAuth consent screen.

## 0.3.0 "Studio voice" (2026-12-10)

- **ElevenLabs voices** (optional). Connect an API key on the Accounts page; it is stored with DPAPI like the platform tokens. Your ElevenLabs voices (premade, added and cloned) appear first in every voice picker.
- The voice step uses ElevenLabs' `with-timestamps` endpoint, so caption timing comes straight from the speech, with no whisper pass. It also passes neighbouring lines for natural flow between scenes.
- Models: Multilingual v2 (default: steady narrator, native speed control), Eleven v4, Flash v2.5 and v4 Turbo. Models without speed control are time-stretched with ffmpeg.
- Credit safety: a preflight check stops before spending if the month's balance can't cover the narration. Scenes are cached, so only changed lines are billed.
- Credit meter on the Accounts page (used, limit, reset date, about how many Shorts are left).
- Settings: ElevenLabs model, stability and style. Channels can now use the default voice from Settings.
- Video Overview tab: change an existing video's voice (with a preview), then re-render.
- Free preview clips for ElevenLabs voices (no credits used).

## 0.2.0 "Growth Studio" (2026-12-10)

Built from a teardown of six viral "Claude makes my content" reels (`docs/analysis/reels-2026-12.md`). The plan is in `docs/plan/v0.2-growth-studio.md`.

**Make**
- Channel profiles: niche, audience, tone, pillars, banned phrases, theme, captions, cast, voice and slots.
- Audience research and a scored idea inbox.
- Outlier discovery for YouTube Shorts through yt-dlp, and reference breakdowns (transcript, contact sheet, Sonnet analysis of the mechanic).
- The script step writes 10 ranked hooks across 21 formulas, a three-layer hook (`hookText` plus a first-frame visual) and `package.json` (titles, captions, first comment, CTA, DM keyword).
- Deterministic script lint (`npm run lint`) catches AI-isms, bait, hook length and timing, missing re-hook, CTA count and pacing. Claude gets one automatic fix round.

**Look and sound**
- Themes `paper`, `mint` and `night`, applied through a palette context across every component.
- Caption styles `karaoke`, `story`, `highlight` and `keyword`. A hook headline shows from frame 0.
- 2D camera: automatic creep, punch-ins, kicks, flash and whip transitions.
- Character: hair, hats, glasses, beards, skin tones, head shapes, 18 poses, 14 faces, a talking mouth, and a 12-character cast.
- Motion-graphics kit: LineChart, BarChart, StatCard, PhoneFrame, ChatCard, Toggle, Notification, Calendar, ProgressSteps, ProgressBar. New props: Desk, Books, Window, Door, SpeechBubble, Coins, Bulb.
- Sound: 4 new effects and 2 new music beds; music ducks automatically under the voice.
- Voice: Kokoro voice blends, a pronunciation lexicon, per-scene speed, and **recording your own voice per scene** in the browser.

**Quality**
- `npm run qa` runs after every render: loudness at −14 LUFS with a true-peak limiter, freeze and black-frame detection, contact sheet, thumbnail.

**Publish and learn**
- YouTube: OAuth with PKCE, resumable upload, `publishAt` scheduling, first comment, analytics with the retention curve.
- Instagram: Reels publishing through a temporary tunnel or rupload, **trial reels**, AI label, insights including skip rate, non-follower reach, private replies.
- Approval queue, per-channel slots in your timezone, scheduler, retry and cancel.
- Analytics sync, per-channel baselines, an ordered flop diagnosis, and "make a fixed version" (a revise job driven by the diagnosis).
- Autopilot (an overnight batch that waits for approval) and comment keyword → DM, both opt-in.
- Tokens are DPAPI-encrypted outside the repo. A dry-run mode (`npm run start:dry`) covers the whole flow without posting.

**App**
- New pages: Home, Ideas, Discover, Publish, Performance, Channels and Accounts. Video page tabs: Overview, Script & voice, Publish, Ask for changes.

## 0.1.0 (2026-12-10)

First public release.

- Remotion 4 component library: character with poses and faces, flat SVG props, kinetic text, word-synced captions, story shell.
- Voice pipeline: Kokoro (English, offline) and edge-tts (Hindi), with whisper.cpp word alignment.
- Synthesised sound effects and music, so there's no licence risk.
- `npm run make`: render plus loudness mastering at −14 LUFS, and a poster frame.
- `npm run stills`: per-scene preview frames and a contact sheet.
- Local web app (`npm start`): library, one-click generation with Claude Sonnet, revisions, live job logs, settings and system checks.
- Claude Code skill and plugin (`skills/animated-shorts`).
- Example story: *The 2-Minute Rule*.
