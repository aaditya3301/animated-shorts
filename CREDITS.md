# Credits and third-party notices

## Guidance adapted from other projects

**[vyralcontent/content-skills](https://github.com/vyralcontent/content-skills)** (MIT)

The rules in these files are distilled and adapted from it, and rewritten for this pipeline:
- `skills/animated-shorts/references/hooks.md`
- `packaging.md`
- `performance.md`
- `research.md`
- parts of `story-formulas.md`

These cover the three-layer hook, hook archetypes and checklist, retention timing, the flop-diagnosis order, trial-reel decisions, caption and CTA rules, and idea mining.

```
MIT License

Copyright (c) 2026 Vyral

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

**Hook formula names**
The 21 formula names follow a public reel by @cookin.code. The definitions are our own.

**Story-channel measurements**
The camera grammar, caption spec and story arc in `story-formulas.md` and `production-rules.md` come from public descriptions of the "animated-shorts-kit" and of the MIT project [mromidev/claude-animated-shorts](https://github.com/mromidev/claude-animated-shorts). We copied ideas only, not code.

## Runtime dependencies

| Dependency | Licence |
|---|---|
| [Remotion](https://remotion.dev) | Remotion License: free for individuals and companies of up to 3 people |
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) via [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) | Apache-2.0 / MIT |
| [edge-tts](https://github.com/rany2/edge-tts) | LGPL-3.0, used as a separate Python package |
| [whisper.cpp](https://github.com/ggerganov/whisper.cpp) (optional) | MIT |
| [yt-dlp](https://github.com/yt-dlp/yt-dlp) (optional) | Unlicense |
| [cloudflared](https://github.com/cloudflare/cloudflared) (downloaded on demand) | Apache-2.0 |
| Baloo 2 font (Google Fonts) | OFL-1.1 |

All sound effects and music are synthesised by `scripts/sounds.py` and belong to this project (MIT).

## Interface design

The app's visual direction (quiet chrome, the video frames as the one rich moment, timecode tags as the signature) was set with [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), CC BY 4.0. No unslop files are redistributed in this repo.
