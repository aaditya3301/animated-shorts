# Hooks

The first 2 seconds decide distribution:
- **Reels:** a 3-second hold of 60% or more is strong; above 70% unlocks reach to non-followers.
- **Shorts:** 70–90% "viewed vs swiped away" breaks out; under 60% flops.

Treat the hook as a system. Never write a single line and move on.

## The three-layer hook

All three layers land together within about 2 s and point at the same idea.

| Layer | Rule | In this repo |
|---|---|---|
| **Verbal** | 5–10 words, spoken before second 2. Lead with the payoff or the stake. One claim, power verbs. | Scene 1 `say` (first sentence) |
| **On-screen text** | 3–7 words, big, upper third. It **compresses** the verbal line and never repeats it. Most interesting word first. No emoji. | `hookText` in story.json (the shell shows it from frame 1 to about 3 s) |
| **Visual** | Frame 1 already shows the conflict or the payoff, so it reads even on a paused player. No fade-in, logo or countdown. | First scene component: something big on screen at frame 0 |

Example: voice "Ravi had 47 unfinished tasks." / text "47 TASKS. 0 DONE." / visual: a wobbling sticky-note tower already on screen.

## The 21 formulas

Pick from these when writing the batch. Label each hook with its formula.

| # | Formula | Pattern |
|---|---|---|
| 1 | The Statistic | "73% of people [do X wrong]." |
| 2 | Someone Else's Result | "[Person] went from [A] to [B] with one change." |
| 3 | The Mistake | "You're [doing X] wrong, and it costs you [Y]." |
| 4 | Contrarian Flip | "Everyone says [X]. That's exactly why [bad outcome]." |
| 5 | The Reveal | "Here's what [familiar thing] is actually doing." |
| 6 | The Superlative | "The fastest / cheapest / weirdest way to [X]." |
| 7 | The Clock | "In 30 seconds you'll know how to [X]." |
| 8 | I Tried It | "I [did X] for 7 days. Day 4 broke me." |
| 9 | The Question | "Why does [everyday thing] always [annoying thing]?" (only if genuinely sharp) |
| 10 | Before and After | Show the after first: "This was [before] 3 days ago." |
| 11 | The Teardown | "Let's take apart why [thing] works." |
| 12 | The Stack | "3 tiny habits that stack into [big result]." |
| 13 | The Warning | "Stop [doing X] if you want [Y]." |
| 14 | The List | "4 things nobody tells you about [X]." (second-best item first, best item last) |
| 15 | The Receipt | Proof first: a number, a screenshot, a result, then how. |
| 16 | The Insider | "I worked in [X]. Here's what we never told you." (only if true) |
| 17 | The Impossible Claim | "A bridge fell because soldiers walked on it." (must be true) |
| 18 | The Comparison | "₹10 vs ₹1,000 [thing]: the difference is one step." |
| 19 | The Origin | "Nobody wanted the first [everyday thing]. Here's why." |
| 20 | The Deadline | "Do this before [moment], or [consequence]." |
| 21 | The Direct Address | "If you [very specific situation], this is for you." |

For story channels, the strongest openers are a **strange action** ("He pushed an empty chair around a grocery store every day.") and an **underdog** ("Everyone laughed at the boy who…").

## Process

1. Write **10 hooks** across at least 3 formulas, and label each one.
2. Score each one against the checklist below, rank them, and pick #1. Keep the other nine in `story.json.hooks` for trial variants later.
3. Write `hookText` (the on-screen compression) and design frame 1 for the winner.

## Checklist

The first three are mandatory. Rewrite the hook if any of them fails.

1. Spoken in under 2 s (≤ 10 words).
2. Leads with the payoff or the stake, not with setup.
3. Has a concrete noun, an odd number (47, not 50; ₹413, not ₹400) or a named stake.
4. Opens a loop or states a consequence.
5. The video actually delivers what the hook promises.
6. Works muted (text plus visual), and works without the visual (voice).
7. The text layer sharpens the voice line and doesn't repeat it.
8. Names or implies the exact viewer.

## Upgrades

Apply these in order to a flat hook:
1. odd specific number
2. true authority signal
3. name the viewer
4. cut the first three words
5. power verb (burned, cracked, ditched, nailed)
6. add a contradiction
7. turn it into a withheld reveal

If it's still flat after 2–3 upgrades, change the formula. If no formula works, the **idea** is weak.

## Never

- "Hey guys" or "welcome back".
- "Today we're going to talk about…"
- "In this video…"
- A logo or intro.
- Asking someone to subscribe before giving value.
- A vague tease ("you won't believe this").
- Bait-and-switch.
- A hook that needs explaining.
- Slow build-up (delete sentences 1–2).
- A year or "once upon a time" as the opener.

Sources: distilled from [vyralcontent/content-skills](https://github.com/vyralcontent/content-skills) (MIT, © 2026 Vyral), the formula names shown by @cookin.code, and the measured story-channel rules in the `animated-shorts-kit` teardown (`docs/analysis/reels-2026-12.md`).
