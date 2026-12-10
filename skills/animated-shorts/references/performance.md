# Reading performance and fixing flops

All thresholds are compared with **the channel's own baseline**: the rolling median of its last 10 posts. Never judge a post on day-one numbers. Read a trial Reel after 24 h, a public Reel after 72 h, and a Short after 48–72 h, because analytics lag.

## Metrics the app syncs

| Platform | Metric | What it tells you |
|---|---|---|
| Instagram | `reels_skip_rate` | Share of viewers who skipped in the first 3 s. This is **the hook**. |
| Instagram | `ig_reels_avg_watch_time` vs length | Body and retention |
| Instagram | `shares`, `saved` per reach | Cold-reach fuel (sends) and usefulness (saves) |
| Instagram | Account reach by follow type | A low **non-follower** share can mean an originality hold-back |
| YouTube | Retention curve (`audienceWatchRatio` at 100 points) | Where the video breaks |
| YouTube | `averageViewPercentage` | Under 30 s, aim for about 65%. At 30–60 s, about 50%. Loops push it past 100%. |
| YouTube | `engagedViews` vs `views` | Engaged views are the ones that pay |
| YouTube | `subscribersGained` | Whether the topic is legible as a channel |

## Diagnosis tree

Run the steps in order and stop at the first failure.

| # | Check | Signal | Action |
|---|---|---|---|
| 1 | **Originality** | Several recent posts lost non-follower reach, and none of them has a hook problem | Post only fully original edits for 30 days. Check for watermarks, reposted clips, and near-duplicates of earlier posts. |
| 2 | **Hook** | Skip rate clearly above baseline, or the retention curve loses > 20% in the first 3 s | Rewrite the first 2 s: pick a different formula from the hook batch, change the frame-1 visual, and add or fix `hookText`. Re-test as a trial Reel or a new Short. |
| 3 | **Body** | Holds the hook, then a cliff at 5–10 s or a slow bleed | Add a re-hook line at 5–8 s, move the payoff (or a taste of it) earlier, and cut a filler scene. |
| 4 | **Topic legibility** | Reach and watch time fine, but about 0 follows or subscribers | Make the topic obvious in first-frame text and caption line 1, and stay on the channel's pillars. |
| 5 | **Send signal** | Watch time fine, shares and saves below baseline | Strengthen the payoff and make the CTA a specific send or save. |
| 6 | **Packaging** | Everything fine except views | The title and caption should be search phrases, with the keyword spoken in the first line. |

## Trial Reels (Instagram)

Trial Reels need a public account with about 1,000 followers or more.

**When to trial:** the hook or topic is uncertain, a flop is being fixed, or a winner's variant is being tested.

| Result after about 24 h | Decision |
|---|---|
| Above the trial baseline | Share it to everyone now |
| OK but not obvious | Let `SS_PERFORMANCE` auto-graduate |
| Below baseline, but the hook held | Topic misfit: re-frame it and trial again |
| Below baseline with a high skip rate | Recut the first 3 s and trial again |

## YouTube

Don't edit a flopped Short. Fix it, then upload it as a **new** Short, with a different hook, the first 2 s recut, and a new title.

## Winners

When a post beats the baseline by 2× or more:
1. Save its **mechanic** (formula, structure, theme) as a reference.
2. Make 2–3 new stories that use the same mechanic on different topics.
3. Trial the strongest alternative hook from its batch.
