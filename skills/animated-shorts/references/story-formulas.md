# Story formulas

Every Short follows the same basic shape:
1. **Hook** (0–2 s)
2. **Escalation**, with a **re-hook at 5–8 s**
3. **Payoff**
4. **One CTA**
5. **Loop** back to the start

Link beats with "but" or "so". Never link them with "and then". The `format` field in story.json picks the formula.

## Pacing targets

| Length | Words | Scenes | Re-hooks |
|---|---|---|---|
| 30 s | 75–100 | 6–7 | 1 at 5–8 s |
| 45 s | 110–150 | 8–9 | 1 at 5–8 s; second-best moment at 3–8 s |
| 60 s | 150–200 | 10–12 | 5–8 s and 25–28 s |

- Speaking rate is 2.6–3.8 words/s. Story channels run at 3.3–3.8.
- No pause longer than 0.4 s.
- Something on screen changes every 1.5–3 s.
- Never describe what the viewer can already see.

## `story`: mockery → vindication

This is the arc used by the biggest animated story channels.

| Beat | Content |
|---|---|
| Hook | A strange action or an underdog: "He spent a week teaching a kettle to whistle." |
| Setup | Who, where, and why it matters to them (1–2 lines). |
| Mockery | People laugh, in short quoted lines: "Bhai, kya kar raha hai?" |
| Worse | It escalates in threes, each bigger than the last. |
| Re-hook | "But then something weird happened…" (5–8 s) |
| Turn | The moment he is right: "You see, …" |
| Payoff | The mockers pay, or are left speechless. Show the result first, then the reason. |
| Callback | The last line echoes the hook (the loop). Cut ≤ 0.5 s after the last word. |

## `origin`: how did this everyday thing start?

The ingredients are one inventor, one problem and one twist. Examples: the shopping cart (1937, folding chairs on wheels), the parking meter, the zebra crossing, the pressure cooker, the dabbawala system.

1. **Hook:** the absurd true fact ("Nobody wanted to use the first shopping cart.").
2. **Setting:** the year and place in a single line, after the hook.
3. **Problem:** one concrete pain with a small exact number ("baskets held 4 kg").
4. **Attempts:** three, escalating.
5. **Twist:** why people resisted, and what changed their minds.
6. **Consequence:** what we live with today.
7. **Callback twist.**

**Facts must be true.** Put the sources in `story.json.sources` (a list of URLs or book titles), and check them before scripting.

## `life-hack`

1. **Hook:** a problem with a number.
2. Why it happens: one line, everyday words.
3. **The hack**, with its name on screen.
4. 2–3 quick examples, each its own beat.
5. Proof or result.
6. CTA.

## `explainer`

1. **Hook:** a question framed as a paradox.
2. The wrong common belief.
3. A simple model built on screen in 2–3 steps, with one everyday analogy.
4. The "aha".
5. Why it matters to *you*.
6. Callback.

## `myth-vs-fact`

1. State the myth as a quote.
2. Stamp it **FALSE**, early, at 3–5 s.
3. Where the myth came from.
4. The real mechanism.
5. What to do instead.
6. One-line verdict.

## `list`

Use 3–5 items. Put the second-best item first and the best item last, with on-screen counters ("1/4"). Give each item one visual and one sentence.

## `experiment`: I tried it

1. **Hook:** "I tried X for 7 days."
2. The rules.
3. Days 1–2 (easy).
4. Day 4 (it breaks).
5. Result with a number.
6. Would I do it again.

## `build`: make something step by step

1. **Hook:** show the finished thing first.
2. Then the steps, one per beat, each visibly adding a piece.
3. Last step: the reveal again, now earned.

## Endings and CTAs

Pick one action, using the content-type table in `packaging.md`. Put an implicit prompt at about 70% of the runtime, and the explicit CTA in the last beat. Never put the CTA before the payoff. Pure entertainment can skip the CTA and just loop.
