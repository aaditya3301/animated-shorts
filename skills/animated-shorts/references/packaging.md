# Packaging: title, caption, comment, CTA

Write `src/stories/<slug>/package.json`. Use the same **topic phrase** in four places: the voiceover, the first-frame text, the title or caption line 1, and the description.

```jsonc
{
  "topic": "2-minute rule",                         // the exact phrase a stranger would search
  "youtube": {
    "title": "The 2-Minute Rule That Fixed My To-Do List",   // ≤ 60 chars ideal (100 max), reads like a search query, echoes the first spoken line
    "description": "The 2-minute rule: if a task takes less than two minutes, do it now…\n\n#Shorts #productivity #studytips",
    "tags": ["2 minute rule", "productivity"],    // barely matter; ≤ 8
    "firstComment": "Which task are you doing right now? 👇"  // posted after upload (pin it manually)
  },
  "instagram": {
    "caption": "2-minute rule for procrastinators…\n\nSend this to the friend with 47 open tabs.\n\n#productivity #studytips #procrastination",
    "firstComment": "",
    "coverOffsetMs": 1200,                          // frame used as the grid cover (keep the subject in the upper 2/3, 3:4 crop)
    "trial": "MANUAL"                               // null | "MANUAL" | "SS_PERFORMANCE"
  },
  "cta": { "type": "send", "line": "Send this to the friend who needs it." },
  "dm": { "keyword": "RULE", "message": "Here's the 2-minute rule cheat sheet: …" }   // optional comment-keyword → DM
}
```

## Platform rules

| Platform | Rules |
|---|---|
| **YouTube Shorts** | **Title:** a search query, ≤ 60 characters visible, and the first spoken line echoes it. **Description:** keyword phrase in the first 125 characters, then 2–3 lines, then hashtags at the end. **Hashtags:** `#Shorts` plus 2–4 niche tags (more than 15 total → all are ignored). **No "subscribe" ask:** it hurts the loop. Custom thumbnails don't show in the feed; the first frame *is* the thumbnail. |
| **Instagram Reels** | **Caption line 1** is the exact searchable phrase. 150–300 characters, one topic. **Hashtags:** 3–5 niche ones at the end of the caption. They don't add reach (Mosseri) but help classification. Vary the set between posts. Never ship a TikTok or CapCut watermark. |

## CTA by content type

Use exactly one ask per video.

| Content | Primary CTA |
|---|---|
| Tutorial or list | **Save**: "Save this for your next exam week." |
| Story or relatable moment | **Send**: "Send this to the friend who…" (a DM send is worth about 3–5× a like for cold reach) |
| Opinion or myth | **Comment a stance**: "Which side are you on, A or B?" (ask for the *content*) |
| Cliffhanger or series | Part 2 / follow, but only after a real payoff |
| Pure entertainment | No CTA; let it loop |

## Comment-keyword → DM

Use a **topical** keyword such as "RULE" or "ROUTINE", never "YES". Deliver the promised thing in the DM before any pitch. Instagram allows one private reply per commenter, within 7 days.

## Bait check

Rewrite the line if any of these is true:
- It asks for the *act* of engaging, not its content.
- It uses a bait phrase: "like for part 2", "comment YES", "tag 3 friends", "double tap", "follow for more".
- The payoff is gated behind an action.
- It stacks several asks.
- It comes before any value.

Final test: would a friend send this sentence in a DM with a straight face?
