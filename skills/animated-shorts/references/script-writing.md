# Writing the script (`story.json`)

## Schema

```jsonc
{
  "title": "The 2-Minute Rule",          // shown in the app
  "lang": "en-us",                        // "en-us" | "en-gb" | "hi"
  "format": "life-hack",                  // story | life-hack | explainer | build | myth-vs-fact
  "voice": { "engine": "kokoro", "name": "af_heart", "speed": 1.05 },  // or {"engine":"elevenlabs","name":"el:<voice_id>","model":"eleven_multilingual_v2","speed":1.1}
  "leadIn": 0.3, "gap": 0.3, "tail": 1.4, // seconds of silence: before, between scenes, after
  "music": "music/marimba-loop.wav",      // optional (theme default otherwise): marimba-loop / pluck-loop / pulse-loop
  "targetSeconds": 45,                    // 30 | 45 | 60
  "theme": "paper",                       // paper | mint | night  (from the channel)
  "captionStyle": "karaoke",              // karaoke | story | highlight | keyword (from the channel)
  "hookText": "47 TASKS. 0 DONE.",        // on-screen hook, 3–7 words, shown from frame 0 to ~3 s
  "keywords": ["47", "rule"],             // words the "keyword" caption style boxes
  "hooks": [{"text": "Ravi had 47 unfinished tasks.", "formula": "The Statistic", "score": 9}],  // all 10, ranked
  "cast": ["ravi"],                       // presets from src/lib/cast.ts
  "sources": [],                          // required for "origin" / factual stories
  "flash": false, "transition": "fade",   // optional style switches
  "lexicon": {"Claude": "Clawd"},         // optional TTS pronunciation fixes
  "scenes": [
    {
      "id": "hook",                       // unique, kebab or camel; Story.tsx keys on it
      "say": "Ravi had 47 unfinished tasks. Then one tiny rule fixed it.",
      "visual": "Ravi under a wobbling pile of sticky notes; counter ticks to 47 on '47'. On 'rule' a glowing 2 MIN card drops in.",
      "hold": 0,                          // optional extra silent seconds after this scene
      "speed": 1.0                        // optional per-scene voice speed
    }
  ]
}
```

## What makes a good Short

1. **Hook in under 2 s.** Open with a specific number, a conflict, a surprising claim, or a character in trouble. Bad: "Today let's talk about productivity." Good: "Ravi had 47 unfinished tasks."
2. **One idea per video.** Each one teaches one rule, tells one story or busts one myth.
3. **A story arc even in a tip video:** problem → why it happens → the fix → proof it works → a one-line call to action.
4. **A named character** (Ravi, Meera, Sam…) makes a life hack feel like a story. Keep the same character within a video.
5. **Spoken, not written.** Short words, contractions, one clause per sentence. Write digits (`47`), not words, so captions show numbers.
6. **Each scene changes the picture.** If two consecutive scenes would look the same, merge them.
7. **Visual notes name trigger words:** "on 'cup' tick the second box".
8. **End fast.** The CTA is ≤ 1 sentence, and the last scene's `tail` gives the loop room.

## Length guide

| Target | Words | Scenes |
|---|---|---|
| 30 s | 70-85 | 6-7 |
| 45 s | 100-120 | 8-9 |
| 60 s | 135-155 | 10-12 |

## Formats

- **story**: a character hits a problem, something changes, and there's a payoff.
- **life-hack**: problem → the hack → 2-3 quick examples → the result.
- **explainer**: a question → a simple model (a diagram that builds up) → the "aha" → why it matters.
- **build**: we make something step by step (a budget, a habit tracker, a paper plane), each step on screen.
- **myth-vs-fact**: state the myth → stamp it FALSE → the real reason → what to do instead.

## Hindi / Hinglish

- Use `"lang": "hi"` and `"voice": {"engine": "edge", "name": "hi-IN-SwaraNeural"}` (female) or `hi-IN-MadhurNeural` (male).
- Write Devanagari. Keep common English words in Latin script, as people actually speak: "फिर एक छोटे से rule ने सब बदल दिया।"
- Keep sentences short; the neural voice handles mixed script well.

## Policy guardrails (YouTube Partner Program, 2026)

- YouTube's "inauthentic content" policy demonetises templated, mass-produced storylines. Every video needs its own concept and point of view.
- No health, finance or legal advice framed as expert advice from an AI persona.
- No real brands, real people or copyrighted characters. "His phone", not a named app.
