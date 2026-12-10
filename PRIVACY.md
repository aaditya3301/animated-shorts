# Privacy Policy

**Animated Shorts** · Effective 10 December 2026

Animated Shorts is open-source software ([source](https://github.com/aaditya3301/animated-shorts), MIT licence) that you run **on your own computer**. It makes code-animated videos and, if you choose, uploads them to your own YouTube and Instagram accounts.

**The author does not run any server for this app. The author does not receive, collect, store, sell or share any of your data.** Everything below describes what the software does on your computer, under your control.

## What the app can access

| Service | Only if you connect it | What the app does with it |
|---|---|---|
| **Google / YouTube** | You sign in with Google and approve each permission | Reads your channel name, **uploads and schedules videos you approve**, posts the first comment you approved, and **reads your own video analytics** (views, watch time, retention) so it can show how each video performed. |
| **Instagram (Meta)** | You paste your own access token | Publishes Reels you approve and reads your own post insights. |
| **ElevenLabs** | You paste your own API key | Sends the narration text of a video to ElevenLabs to produce the voice-over. |
| **Claude (Anthropic)** | Through your own Claude Code login | Your video idea and script are sent to Claude to write and animate videos. When you press "make a fixed version", a short text of recommended fixes for that video is included. Raw analytics are not sent. |

The app only acts when you ask it to. Nothing is uploaded until you approve a video.

## Google user data

The permissions requested are: `youtube.upload`, `youtube.force-ssl`, `youtube.readonly` and `yt-analytics.readonly`.

- **Use:** only to provide the features you see in the app: uploading your videos, posting your approved first comment, and showing your own performance numbers.
- **Storage:** the OAuth tokens are stored **only on your computer**, encrypted with Windows DPAPI (macOS/Linux: a user-only file). Analytics numbers are kept in a local data folder on your computer. Nothing is sent to the author.
- **Sharing:** Google user data is not sold, not used for advertising, not shared with third parties, and not used to train machine-learning models. No person reads it.
- **Deletion:** click **Disconnect** on the Accounts page to delete the stored tokens, or delete the app's data folder. You can also revoke access at any time at <https://myaccount.google.com/permissions>.

Animated Shorts' use and transfer to any other app of information received from Google APIs will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements.

## Children

The app is not directed at children. For each YouTube upload you choose whether the video is "made for kids".

## Changes

If this policy changes, the new version will be published at this address with a new date.

## Contact

Open an issue at <https://github.com/aaditya3301/animated-shorts/issues>.
