// Runs Claude Code headless (`claude -p`) for the writing steps, always on Sonnet,
// with a tight tool allow-list, and turns its stream-json output into log lines + usage.
import {spawn} from 'node:child_process';
import path from 'node:path';
import {ROOT, loadConfig} from '../../scripts/config.mjs';
import {resolveClaude} from '../../scripts/system.mjs';

const SKILL = 'skills/animated-shorts/SKILL.md';
const REF = 'skills/animated-shorts/references';
const ONLY_SHELL = (cmds) =>
	`Tools: use Read/Glob/Grep to inspect files and Write/Edit to change them. ${
		cmds.length ? `The only shell commands that work are exactly ${cmds.map((c) => `\`${c}\``).join(' and ')}; anything else (pipes, &&, python, sed, PowerShell) is blocked, so don't try.` : 'Shell commands are not available.'
	}`;

const FORMATS = {
	story: 'story — mockery → vindication arc (see story-formulas.md)',
	origin: 'origin — how did this everyday thing start (one inventor, one problem, one twist; true facts with sources)',
	'life-hack': 'life-hack — problem → hack → 2–3 quick examples → result',
	explainer: 'explainer — paradox question → simple visual model → aha → why it matters',
	'myth-vs-fact': 'myth-vs-fact — state myth → stamp FALSE early → origin of the myth → real mechanism → what to do',
	list: 'list — 3–5 items, second-best first, best last, on-screen counters',
	experiment: 'experiment — "I tried X for 7 days" with a day-4 twist and a numeric result',
	build: 'build — show the finished thing first, then build it step by step',
};

export const prompts = {
	research: ({channelBrief, out}) => `Do audience problem research for this YouTube Shorts / Instagram Reels channel.

${channelBrief}

Read ${REF}/research.md section 1 and follow it exactly. Write the result as markdown to ${out} (create folders as needed): the 8 lists (10 items each, item 8 = the audience's exact phrases, in their language/Hinglish where relevant), then the top-10 problems table scored 1–10 on pain, frequency, visual potential, shareability with totals, sorted. Use your general knowledge of this audience; be concrete and specific to India where the audience is Indian.
${ONLY_SHELL([])}
Reply with one line when done.`,

	ideas: ({channelBrief, research, out, count, references}) => `Generate ${count} video ideas for this channel.

${channelBrief}

Read ${REF}/research.md (sections 2–3), ${REF}/hooks.md and ${REF}/story-formulas.md.${research ? ` Read the audience research in ${research} and build ideas from its top problems and phrases.` : ''}${references ? ` Also read these reference breakdowns and reuse their mechanics (never their content): ${references}.` : ''}
Run the filter (hook test, viewer tag, CTR/retention/payoff/wow scores, visual check) and keep only the best ${count}.
Write a JSON array to ${out}: [{"title": "...", "idea": "2–3 sentence brief a writer can script from", "format": one of ${Object.keys(FORMATS).join('|')}, "pillar": "...", "hook": "best spoken hook (≤10 words)", "hookFormula": "one of the 21 formulas", "hookText": "3–7 word on-screen line", "viewer": "core|casual|new", "scores": {"ctr": 1-10, "retention": 1-10, "payoff": 1-10, "wow": 1-10}, "why": "one line"}].
Every idea must be showable with flat cartoon characters, props and kinetic text (no stock footage). No real brands or real people.
${ONLY_SHELL([])}
Reply with one line when done.`,

	breakdown: ({transcript, sheet, info, out}) => `Break down this reference Short so we can reuse its MECHANIC (never its content).

Video info: ${info}
Transcript with timestamps: ${transcript}
Contact sheet (one frame per second, read it as an image): ${sheet}

Read ${REF}/hooks.md and ${REF}/story-formulas.md. Then write JSON to ${out}:
{"hookLine": "...", "hookFormula": "one of the 21", "hookText": "on-screen text in the first frames, if any", "firstFrame": "what is on screen at 0 s", "format": "closest format", "beats": [{"t": seconds, "what": "beat purpose + what happens"}], "rehookAt": seconds or null, "payoffAt": seconds, "wordsPerSecond": number, "cta": "what they ask and when", "loop": "how the end connects to the start, or null", "visualStyle": "camera, captions, colours, pacing", "whyItWorked": ["3–5 specific reasons"], "mechanic": "one sentence describing the reusable pattern", "adaptIdeas": ["3 new, original story ideas for OUR channel that reuse the mechanic on different topics"]}
${ONLY_SHELL([])}
Reply with one line when done.`,

	script: ({slug, idea, format, lang, voice, seconds, character, channelBrief, channel, research, reference}) => `Write the script for a new code-animated YouTube Short / Instagram Reel.

${channelBrief}

Brief:
- Idea: ${idea}
- Format: ${FORMATS[format] || format}
- Target length: ${seconds} seconds
- Language: ${lang === 'hi' ? 'Hindi/Hinglish — write Devanagari, keeping common English words in Latin script.' : 'English'}
${character ? `- Main character: ${character}\n` : ''}${research ? `- Audience research (use its problems and exact phrases): ${research}\n` : ''}${reference ? `- Reference breakdown (reuse its mechanic only, never its content): ${reference}\n` : ''}
Read, in order: ${SKILL} (section "1. Script"), ${REF}/hooks.md, ${REF}/story-formulas.md, ${REF}/humanizer.md, ${REF}/packaging.md, and src/stories/two-minute-rule/story.json as a format example (do not copy its story).

Process: write 10 hooks across ≥3 of the 21 formulas → score with the checklist → pick the best → write the script with the formula's beats, a re-hook at 5–8 s, payoff, one CTA, loop → run the humanizer pass.

Create exactly two files:
1. src/stories/${slug}/story.json with: "title", "lang": "${lang === 'hi' ? 'hi' : 'en-us'}", "format": "${format}", "targetSeconds": ${seconds}, "voice": ${JSON.stringify(voice)}, "theme": "${channel.theme}", "captionStyle": "${channel.captionStyle}", "hookText" (3–7 words), "keywords" (3–8 words to emphasise in captions), "hooks" (all 10 as {"text","formula","score"} ranked, #1 used), "cast" (characters used, from src/lib/cast.ts names: ${channel.cast.join(', ') || 'ravi, meera'}), ${format === 'origin' ? '"sources" (URLs/books for every fact), ' : ''}"leadIn": 0.3, "gap": 0.3, "tail": 1.2, and "scenes" [{"id","say","visual"}]. Scene 1's first sentence is the spoken hook (≤10 words).
2. src/stories/${slug}/package.json following packaging.md (topic, youtube{title,description,tags,firstComment}, instagram{caption,firstComment,coverOffsetMs,trial:null}, cta, dm${channel.cta?.keyword ? ` with keyword "${channel.cta.keyword}"` : ' (omit dm unless the video promises a resource)'}).

${ONLY_SHELL([])} Do not create or edit any other file. When done, reply with just the title.`,

	fixScript: ({slug, problems}) => `The script in src/stories/${slug}/story.json failed these automatic checks:

${problems}

Fix every error (and as many warnings as you sensibly can) by editing story.json only. Keep the story and scene ids; change wording. Read skills/animated-shorts/references/humanizer.md and hooks.md if needed.
${ONLY_SHELL([])}
Reply with one line when done.`,

	animate: ({slug, theme, captionStyle}) => `Animate the code-animated Short in src/stories/${slug}/.

story.json has the script and visual notes; timeline.json has the generated scene and word timings. Do not edit either file.

1. Read ${SKILL} (sections "3. Animate" and "4. Check"), ${REF}/component-library.md and ${REF}/production-rules.md.
2. Read src/stories/two-minute-rule/Story.tsx as the worked example of structure and quality. Invent this story's own visuals; don't copy its scenes. Read src/lib files only when you need an exact prop signature.
3. This story uses theme "${theme}" and caption style "${captionStyle}" (the shell applies both; keep the caption zone clear: ${captionStyle === 'highlight' ? 'TOP band y < 380' : 'BOTTOM band y > 1250'}). If story.json has "hookText", the shell shows it at the top for the first ~3 s — keep scene 1's top area (y < 360) clear and make frame 0 of scene 1 already show the conflict.
4. Use the cast presets from story.json "cast" via <Character preset="..."/>, the motion-graphics kit (src/lib/ui.tsx) where data/UI helps, Camera punch-ins on key words and kicks on impacts (src/lib/Camera.tsx), and Sfx on visual events.
5. Write src/stories/${slug}/Story.tsx exporting \`scenes\` (one component per scene id in story.json) and \`Story\`, like the example. Sync beats to words with useScene().cue().
6. Run \`npm run typecheck\` and fix every error in your file.
7. Run \`npm run stills -- ${slug}\`, then Read out/stills/${slug}/sheet.png (one tile per scene). Fix overlaps, text in the caption band, empty tiles, unreadable text. At most 2 check rounds.

Only edit files inside src/stories/${slug}/ (and add generic components to src/lib/props.tsx if you truly need one).
${ONLY_SHELL(['npm run typecheck', `npm run stills -- ${slug}`])}
Reply with one short line when done.`,

	fixTypes: ({slug, errors}) => `The Short in src/stories/${slug}/ fails its code checks (TypeScript errors and/or cue() calls that point at words no longer in story.json's narration). Fix src/stories/${slug}/Story.tsx so \`npm run typecheck\` passes and every cue('word') uses a word that exists in that scene's "say" text. Change only what is needed.
${ONLY_SHELL(['npm run typecheck'])}
Errors:

${errors.slice(0, 6000)}`,

	revise: ({slug, feedback}) => `Revise the code-animated Short in src/stories/${slug}/ based on this feedback:

"""${feedback}"""

Read ${SKILL} (section "Revising") and the reference files you need (hooks.md / performance.md for hook or retention fixes). Make the smallest change that fully addresses the feedback.
- Visual changes: edit src/stories/${slug}/Story.tsx (or generic components in src/lib/ if the feedback is about the shared style).
- Narration, hook or voice changes: edit "say", "hookText", "hooks" or "voice" in src/stories/${slug}/story.json. Keep scene ids stable unless new scenes are needed; Story.tsx must have one component per scene id. The app regenerates the voice after you finish. Don't edit timeline.json.
- If the hook or topic changed, update src/stories/${slug}/package.json to match.
Then run \`npm run typecheck\` and fix errors. If you changed visuals, run \`npm run stills -- ${slug}\` and Read out/stills/${slug}/sheet.png once to verify.
${ONLY_SHELL(['npm run typecheck', `npm run stills -- ${slug}`])}
Reply with one line describing what you changed.`,
};

const ALLOWED = {
	research: ['Read', 'Write', 'Glob', 'Grep'],
	ideas: ['Read', 'Write', 'Glob', 'Grep'],
	breakdown: ['Read', 'Write', 'Glob', 'Grep'],
	script: ['Read', 'Write', 'Glob', 'Grep'],
	fixScript: ['Read', 'Edit', 'Write', 'Glob', 'Grep'],
	animate: ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash(npm run typecheck)', 'Bash(npm run stills:*)'],
	fixTypes: ['Read', 'Edit', 'Glob', 'Grep', 'Bash(npm run typecheck)'],
	revise: ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash(npm run typecheck)', 'Bash(npm run stills:*)'],
};

const short = (s, n = 160) => {
	const one = String(s).replace(/\s+/g, ' ').trim();
	return one.length > n ? one.slice(0, n - 1) + '…' : one;
};

const describeTool = (b) => {
	const i = b.input || {};
	const target = i.file_path ? path.relative(ROOT, i.file_path) || i.file_path : i.command || i.pattern || i.path || '';
	return `→ ${b.name}${target ? ' ' + short(target, 120) : ''}`;
};

/**
 * Runs one Claude step. Resolves with {ok, result, usage}; calls onLog(line) as it goes.
 * `onSpawn(child)` lets the job runner cancel it.
 */
export const runClaude = ({kind, vars, onLog, onSpawn}) =>
	new Promise((resolve) => {
		const cfg = loadConfig();
		const model = cfg.claude?.model || 'sonnet';
		const bin = resolveClaude(cfg.claude?.bin);
		const args = [
			'-p',
			'--model', model,
			'--output-format', 'stream-json',
			'--verbose',
			'--permission-mode', 'acceptEdits',
			'--strict-mcp-config',
			'--no-session-persistence',
			'--disallowedTools', 'WebFetch', 'WebSearch', 'Task', 'Agent', 'NotebookEdit',
			'--allowedTools', ...ALLOWED[kind],
		];
		onLog(`Claude (${model}) · ${kind}`);
		const child = spawn(bin, args, {cwd: ROOT, windowsHide: true, env: {...process.env, PYTHONIOENCODING: 'utf-8'}});
		onSpawn?.(child);
		child.stdin.end(prompts[kind](vars));

		let buf = '';
		let final = null;
		let stderr = '';
		const handle = (line) => {
			if (!line.trim()) return;
			let ev;
			try {
				ev = JSON.parse(line);
			} catch {
				return onLog(short(line, 300));
			}
			if (ev.type === 'assistant') {
				for (const b of ev.message?.content || []) {
					if (b.type === 'text' && b.text?.trim()) onLog(`Claude: ${short(b.text, 300)}`);
					if (b.type === 'tool_use') onLog(describeTool(b));
				}
			} else if (ev.type === 'user') {
				for (const b of ev.message?.content || []) {
					if (b.type === 'tool_result' && b.is_error) {
						const t = Array.isArray(b.content) ? b.content.map((c) => c.text || '').join(' ') : b.content;
						onLog(`  ! ${short(t, 240)}`);
					}
				}
			} else if (ev.type === 'result') {
				final = ev;
			}
		};
		child.stdout.on('data', (d) => {
			buf += d.toString('utf8');
			let i;
			while ((i = buf.indexOf('\n')) >= 0) {
				handle(buf.slice(0, i));
				buf = buf.slice(i + 1);
			}
		});
		child.stderr.on('data', (d) => (stderr += d.toString('utf8')));
		child.on('error', (e) => resolve({ok: false, result: `Could not start Claude Code (${bin}): ${e.message}`, usage: null}));
		child.on('close', (code) => {
			if (buf) handle(buf);
			const u = final?.usage || {};
			const usage = final
				? {
						model,
						step: kind,
						input: u.input_tokens || 0,
						output: u.output_tokens || 0,
						cacheRead: u.cache_read_input_tokens || 0,
						cacheWrite: u.cache_creation_input_tokens || 0,
						costUsd: final.total_cost_usd || 0,
						turns: final.num_turns || 0,
						at: Date.now(),
					}
				: null;
			const ok = code === 0 && final && !final.is_error;
			resolve({ok, result: final?.result || short(stderr, 500) || `claude exited with code ${code}`, usage});
		});
	});
