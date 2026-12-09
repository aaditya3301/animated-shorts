# Component library (`src/lib`)

Import paths are relative to `src/stories/<slug>/Story.tsx`, e.g. `'../../lib/Character'`.

## Canvas & layout — `theme.ts`

- `W = 1080`, `H = 1920`, `CAPTION_Y = 1370`, `FONT` (Baloo 2, Latin + Devanagari).
- Colours `C`: `paper paper2 ink inkSoft orange yellow teal pink red green blue white skin hair`.

## Timing — `timeline.tsx`

- `useScene()` → `{cue(word, nth?), cueEnd(word, nth?), len, fps, voiceAt, scene}`. All frames are relative to the scene start. `cue()` throws if the word isn't in that scene's narration; use an index (`cue(0)`) to target a word by position.
- `useTimeline()` → the whole timeline.

## Motion helpers — `motion.ts`

| Helper | Returns |
|---|---|
| `pop(frame, at, fps, damping=11)` | spring 0→1 with overshoot, starting at `at` |
| `smooth(frame, at, fps)` | spring 0→1 without overshoot |
| `ramp(frame, from, to, easing=EASE_OUT)` | clamped 0→1 |
| `lerp(a, b, t)` | number |
| `wobble(frame, amp, speed, phase)` | idle sine offset |
| `shake(frame, at, strength, len)` | `{x, y}` decaying offset; apply as `translate` on the scene root |
| `EASE_OUT`, `EASE_IN_OUT` | easings |

## Character — `Character.tsx` (use inside `<Stage>`)

```tsx
<Character
  x={360} y={1180}            // feet position on the 1080x1920 canvas
  scale={1.25} facing={1}     // facing -1 mirrors
  shirt={C.orange}
  keys={[
    {at: 0, pose: 'idle', face: 'bored', look: [0.8, -0.4]},
    {at: cue('Then'), pose: 'cheer', face: 'happy'},
  ]}
  hands={{r: <Phone scroll={frame * 0.1} />}}   // prop drawn at the right hand
/>
```

- **Poses:** `idle slump cheer wave point pointLeft pointUp holdPhone type push shrug think walk`. They blend over 7 frames. `walk`, `type`, `push`, `wave` and `cheer` animate by themselves.
- **Faces:** `neutral happy sad shock bored determined wink`. The character blinks by itself.
- **`look`:** `[x, y]` in −1..1 moves the eyes.
- **Size:** at scale 1 the character is ~410 px tall (feet → top of head). The head centre is at `y − 352·scale`.
- **Extra props:** `spin` (deg, whole body), `opacity`, `seed` (desyncs blink/breath between two characters).

## SVG props — `props.tsx`

- `<Stage>`: a full-canvas SVG (viewBox 0 0 1080 1920). Draw characters and props in it; later children sit on top.
- `<At x y scale rot opacity>`: places a prop. `<PopIn at x y scale rot>`: places it and pops it in at frame `at`.

| Prop | Props | Approx size at scale 1 |
|---|---|---|
| `StickyNote` | `color, size=120` | 120² |
| `Phone` | `scroll, size` | 84×160 |
| `Clock` | `hours, size` | Ø180 |
| `Laptop` | `open 0..1`, children = screen content (SVG, screen spans x −172..172, y −234..−16) | 460×284 |
| `Cup`, `Basket`, `MessageIcon` | – | ~120 |
| `Weight` | `label, size, color` | 270×250 |
| `ThoughtBubble` | `w, h`, children | w×h |
| `TimerRing` | `progress 0..1, label, r=150, color` | Ø2r |
| `Checkbox` | `checked 0..1, size=64` | size² |
| `Ball` | `r, spin` | Ø2r |
| `Sparkle` | `size, color` | 2·size |
| `Confetti` | `at, x, y, count` | burst |

## HTML text — `text.tsx` (place outside `<Stage>`; HTML after a Stage sits on top)

| Component | Use |
|---|---|
| `Title text at y size color gap accent=[words] accentColor times=[frames]` | Headline whose words pop in one by one. `times` syncs each word to a cue. |
| `Stamp text at x y color size rot` | A rubber stamp slams in. Use it for verdicts: LATER, FALSE, DONE. |
| `Chip text at x y bg color size rot` | Pill label. |
| `Counter from to a b x y size color label appearAt` | Rolling number. `color` may be `(v) => string`. |
| `Typewriter text a b style` | Types out between frames a and b. |
| `Strike at x y w color thick` | Strike-through bar drawn from `at`. |

## Shell — `Shell.tsx`

- `StoryShell timeline scenes music musicVolume background captions`: lays out the scenes by the timeline and adds the narration, looping music and captions. A scene id with no component renders a placeholder.
- `<Sfx name at volume>` with names `pop tick ding whoosh thud stamp key success`. Place it inside a scene; `at` is a scene frame.
- `Paper`: the default background. Pass your own as `background`.

## Adding to the library

When a story needs something new, such as a car, a plant, a chart bar or a second character colour, add a **generic** component to `props.tsx` (or a new `src/lib/*.tsx`) and document it here. Keep the flat style: bold `C.ink` outlines, 3-4 colours from `C`, no gradients on props.
