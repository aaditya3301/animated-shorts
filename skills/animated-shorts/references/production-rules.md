# Production rules

## Layout (1080×1920)

```
y    0 ┌────────────────────────┐
       │  top 150: keep sparse  │  (Shorts header UI)
  150  ├────────────────────────┤
       │  STAGE                 │  titles, props, character
       │  ground (feet) ≈ 1180  │
 1250  ├────────────────────────┤
       │  captions 1370–1500    │  owned by StoryShell, keep clear
 1540  ├────────────────────────┤
       │  bottom ~380: Shorts UI│  nothing important here
 1920  └────────────────────────┘
```

- Keep everything inside x 60–960. Nothing may extend past the canvas edges: cards, charts, chips and characters must fit completely, even mid-animation. The right 120 px stays free of key info, because the like and comment buttons sit there.
- Big text is 90-170 px. Nothing under 40 px.
- Use at most 3 things moving at once, with one focal point per beat.
- When a character and text share a scene, put the text above the head (head top ≈ `GROUND − 420·scale`).
- Bursts (`Confetti`) fly over everything drawn before them. Start them away from numbers and titles, or render the text after the `<Stage>` so it stays on top.

## Camera grammar (measured from top animated story channels)

- Something moves in about 90% of frames. The shell's creep means no hold is static. Add direction on top of it.
- **Push in on the key noun** of the line: start about 3 frames before its `cue()`, glide 14–20 frames, zoom 1.2–1.4.
- **Kick** on impacts (`kicks`), and use a `whip` transition or a `Flash` for jumps in place or time.
- Use one big camera move per scene at most. Let the next scene reset it.
- Different colours or themes for different channels are fine, but stay consistent within one video.

## Timing

- Something new must happen at least every ~1.5 s. Tie it to a cue word.
- Entrances: `pop` for objects, `ramp` slides for cards, and `Title` for headlines (4-frame stagger).
- An element can appear 2-4 frames *before* its word; that reads as synced.
- Hold the final pose ~0.5 s before the scene ends; the next scene fades in over 6 frames.

## Sound

- Use one sfx per visual event (pop on appear, tick on a check, whoosh on fast motion, thud or stamp on impact, success on a payoff). Don't stack more than 2 on the same frame.
- Music volume is ~0.09 under the voice. The default bed is `music/marimba-loop.wav`.
- All bundled audio is synthesised by `scripts/sounds.py`, so there's no licence risk. Outside music should come only from the YouTube Audio Library, with its licence noted.

## Quality checklist (run on the stills sheet)

- [ ] Every tile shows a clear focal point. No tile is just the background.
- [ ] No text overlaps another text or the character's face.
- [ ] Nothing important falls below y ≈ 1250 apart from the captions.
- [ ] Colours stay within the palette. Text has contrast (ink on paper, or white with an ink outline).
- [ ] The character's pose or face changes at least every scene.
- [ ] The last scene contains the CTA, plus a visual payoff (confetti, a check, a cheer).
