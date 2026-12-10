# Component library (`src/lib`)

Import paths are relative to `src/stories/<slug>/Story.tsx`, e.g. `'../../lib/Character'`.

## Theme & layout (`theme.ts`)

- `W = 1080`, `H = 1920`, `FONT` (Baloo 2, Latin + Devanagari).
- **Themes:** `paper` (cream), `mint` (blueprint grid), `night` (dark + spotlight). Set `"theme"` in story.json and the shell applies it.
- **Colours:** inside a component, `const P = usePalette();` gives the active palette:
  - `P.text` — headline text.
  - `P.line` — outlines and limbs.
  - `P.card` / `P.cardText` — light surfaces.
  - `P.accent` / `P.accent2` — highlights.
  - Fixed colours that are the same in every theme: `orange yellow teal pink red green blue purple white skin`.
  - The static `C` export is the paper palette. Prefer `usePalette()` so night and mint stay readable.
- **Caption zone:** the shell draws captions. `karaoke`, `story` and `keyword` sit in the **bottom band** (y > 1250). `highlight` sits in the **top band** (y < 380). Keep that zone clear.
- **Hook headline:** if story.json has `"hookText"`, the shell shows it at y ≈ 120–330 from frame 0 to about 3 s. Keep scene 1's top area clear, and make frame 0 already show the conflict.
- **Other story.json switches:** `"flash": true` adds a white flash after the hook. `"transition"` can be `"fade"` (default), `"whip"` or `"cut"`. `"camera": "static"` turns off the automatic creep.

## Timing (`timeline.tsx`)

- `useScene()` returns `{cue(word, nth?), cueEnd(word, nth?), len, fps, voiceAt, scene}`. All frames are relative to the scene start.
- `cue()` throws if the word isn't in that scene's narration. Use an index (`cue(0)`) to target a word by position.

## Motion (`motion.ts`)

| Helper | Returns |
|---|---|
| `pop(frame, at, fps, damping=11)` | spring 0→1 with overshoot |
| `smooth(frame, at, fps)` | spring 0→1, no overshoot |
| `ramp(frame, from, to, easing)` | clamped 0→1 |
| `lerp(a, b, t)` | number |
| `wobble(frame, amp, speed, phase)` | idle sine offset |
| `shake(frame, at, strength, len)` | `{x, y}` decaying offset |

## Camera (`Camera.tsx`)

The shell already wraps every scene in a gentle creep (push-in, with an occasional pull-back), so no hold is ever static. For direction, wrap the scene's content yourself:

```tsx
<Camera keys={[{at: 0, zoom: 1}, {at: cue('rule') - 3, zoom: 1.35, x: 540, y: 520, dur: 16}]} kicks={[cue('BOOM')]}>
  <Stage>…</Stage>
  <Title … />
</Camera>
```

- `x, y` is the focus point the zoom happens around.
- A move starts 4 frames before `at` and glides over `dur` frames (default 18) with smootherstep.
- `kicks` add a short shake and zoom bump on impacts.
- `<Flash at={…} />` gives a 4-frame white flash.
- **Push in on the key noun of the line.** That is the single most effective move.

## Character (`Character.tsx`), used inside `<Stage>`

```tsx
<Character x={360} y={1180} scale={1.2} preset="meera" facing={1}
  keys={[{at: 0, pose: 'idle', face: 'bored', look: [0.8, -0.4]}, {at: cue('Then'), pose: 'cheer', face: 'happy'}]}
  hands={{r: <Phone scroll={frame * 0.1} />}} talking />
```

- **`preset`:** a cast member from `cast.ts`: `ravi meera arjun priya dadi dadu boss kid sam neha inventor singh`. Use the story's `"cast"`. `kid` needs `scale ≈ 0.65`.
- **`look`:** overrides or builds a custom character:
  - `hair`: tuft, bob, bun, curly, long, spiky, side, bald
  - `hairColor`, `shirt`, `skin`, `glasses`
  - `beard`: none, stubble, full
  - `mustache`
  - `hat`: cap, beanie, fedora, turban, plus `hatColor`
  - `headShape`: 2 = round … 2.6 = square
  - `headW`, `headH`, `body`, `blush`, `bindi`
- **Poses:** `idle slump cheer wave point pointLeft pointUp holdPhone type push shrug think walk run sit facepalm carry jump crossArms`. They blend over 7 frames. `sit` lowers the body so it sits on a chair or desk-height object.
- **Faces:** `neutral happy sad shock bored determined wink angry confused smug cry sleepy laugh worried`.
- **`talking`:** the mouth flaps while narration words are spoken. Use it when this character is the narrator or is speaking.
- **Size:** at scale 1 a character is about 410 px tall. The head centre sits at `y − 352·scale`. Put two characters at least `260·scale` apart.

## SVG props (`props.tsx`), placed with `<At x y scale rot>` or `<PopIn at x y>` inside `<Stage>`

| Prop | Props | Notes |
|---|---|---|
| `StickyNote` | `color, size` | |
| `Phone` | `scroll, size, screen` | `screen` = custom SVG inside x −34..34, y −68..68 |
| `Clock` | `hours, size` | |
| `Laptop` | `open 0..1`; children = screen content | screen area is x −172..172, y −234..−16 |
| `Cup` | `color` | |
| `Basket` | | |
| `MessageIcon` | `color` | |
| `Weight` | `label, size, color` | |
| `ThoughtBubble` | `w, h`; children | |
| `SpeechBubble` | `text, w, size, tail` | |
| `TimerRing` | `progress, label, r, color` | |
| `Checkbox` | `checked 0..1, size` | |
| `Ball` | `r, spin, color` | |
| `Sparkle` | `size, color` | |
| `Confetti` | `at, x, y, count` | flies over earlier layers; draw text after it |
| `Desk` | `w, color` | top surface at y = 0 |
| `Books` | `count` | can be fractional while the stack grows |
| `Window` | `night, w, h` | |
| `Door` | `open 0..1, color` | |
| `Coins` | `count` | |
| `Bulb` | `on 0..1` | |

## Motion-graphics kit (`ui.tsx`)

HTML elements, absolutely positioned. Every component takes `at` (the frame it pops in) plus x/y/w.

| Component | Use |
|---|---|
| `Card` | Generic rounded card with children. |
| `LineChart` | `points` (0..1), `label`, `badge {text, color}`, `window [a, b]`. Retention-style curve drawn between frames `a` and `b`; `window` shades part of it (for example the first 3 s). |
| `BarChart` | `values`, `highlight` indexes, `median`, `label`, `topLabel`. Outliers above a median line. |
| `StatCard` | `label`, `value` (counts up), `suffix`, `delta`, `format`. |
| `PhoneFrame` | `x, y, scale, tilt`; children = HTML app screen. |
| `ChatCard` | `title`, `lines [{text, at}]`. Assistant message with ✓ lines appearing one by one. |
| `Toggle` | `label`, `sub`, `on` (frame it switches on). |
| `Notification` | `title`, `body`, `icon`, `y`, `hold`. Toast that slides in from the top. |
| `Calendar` | `month`, `days`, `filled`, `a`, `b`. Month grid filling up. |
| `ProgressSteps` | `steps [{text, done}]`, `title`. Checklist ticking off. |
| `ProgressBar` | `from`, `to`, `a`, `b`, `label`. |

## Text (`text.tsx`), HTML placed outside or after `<Stage>`

| Component | Use |
|---|---|
| `Title` | `text`, `at`, `y`, `size`, `color`, `gap`, `accent`, `accentColor`, `times`. Words pop in. |
| `Stamp` | Verdicts: FALSE, LATER, DONE. |
| `Chip` | Pill label. |
| `Counter` | Rolling number; `color` can be a function. |
| `Typewriter` | Text that types itself out. |
| `Strike` | Strike-through line. |

## Sound

`<Sfx name at volume>` plays a sound at frame `at`. Names: `pop tick ding whoosh swoosh thud stamp key success boing click riser`. Use `riser` before a reveal, `boing` for comedy, and `click` for UI taps. Music follows the theme and ducks automatically under the voice.

## Adding to the library

If a story needs something new, add a **generic** component to `props.tsx` (or a new `src/lib/*.tsx`) and document it here. Use `usePalette()` colours and bold `P.line` outlines; keep props free of gradients.
