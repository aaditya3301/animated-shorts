# Humanizer: sound like the channel, not like a chatbot

Run this pass on every script before saving it. `npm run lint -- <slug>` enforces the phrase list in `scripts/lint-rules.json`. Words on that list fail the lint.

## Rewrite rules

- **Spoken rhythm.** Contractions; one idea per sentence; 4–14 words per sentence. Vary the length, and include one very short sentence per scene ("Six!").
- **Concrete beats abstract.** A specific number, an object, a name or a place. "Ravi's list went from 47 to 3" beats "productivity improved dramatically".
- **No throat-clearing.** Start mid-thought. Delete the first sentence of a draft if it only sets things up.
- **No summary voice.** Don't announce what you're about to say ("Let's dive in", "Here's the thing").
- **One stance.** Commit; no hedging ("might potentially", "it's important to note").
- **The channel's tone.** Use `tone` and `bannedPhrases` from the channel profile. For Hinglish, mix the way people actually talk ("bhai, ye scene dekho"), not word-by-word translation.

## Banned (AI-isms)

These fail the lint. The canonical list lives in `scripts/lint-rules.json`:

- in today's fast-paced world
- game-changer
- delve
- unlock (your) potential
- elevate
- navigate the complexities
- tapestry
- realm
- in the realm of
- embark on a journey
- a testament to
- it's important to note
- let's dive in
- buckle up
- without further ado
- in conclusion
- revolutionize
- seamlessly
- leverage
- harness the power
- ever-evolving
- landscape (as a metaphor)
- whether you're a … or a …
- look no further
- picture this
- imagine a world
- not just X, but Y (more than once)
- "Ever wondered…" as an opener

## Before and after

> ~~In today's fast-paced world, content is a game-changer. Let's delve into unlocking your full potential.~~
> Most of my reels flopped. Then I changed the first 3 seconds.
