// Runs Claude Code headless (`claude -p`) for the writing steps, always on Sonnet,
// with a tight tool allow-list, and turns its stream-json output into log lines + usage.
import {spawn} from 'node:child_process';
import path from 'node:path';
import {ROOT, loadConfig} from '../../scripts/config.mjs';
import {resolveClaude} from '../../scripts/system.mjs';

const SKILL = 'skills/animated-shorts/SKILL.md';
const REF = 'skills/animated-shorts/references';

const FORMATS = {
	story: 'story: a character hits a problem, something changes, payoff',
	'life-hack': 'life-hack: problem, the hack, 2-3 quick examples, result',
	explainer: 'explainer: a question, a simple visual model, the aha, why it matters',
	build: 'build: make something step by step on screen',
	'myth-vs-fact': 'myth-vs-fact: state the myth, stamp it FALSE, the real reason, what to do instead',
};

export const prompts = {
	script: ({slug, idea, format, lang, voice, seconds, character}) => `You are writing the script for a new code-animated YouTube Short.

Read ${SKILL} (section "1. Script") and ${REF}/script-writing.md first. Use src/stories/two-minute-rule/story.json only as a format example. Do not copy its story.

Brief:
- Idea: ${idea}
- Format: ${FORMATS[format] || format}
- Target length: about ${seconds} seconds
- Language: ${lang === 'hi' ? 'Hindi/Hinglish. Write Devanagari, keeping common English words in Latin script.' : 'English'}
${character ? `- Main character's name: ${character}\n` : ''}
Create exactly one file: src/stories/${slug}/story.json
Use "lang": "${lang === 'hi' ? 'hi' : 'en-us'}", "format": "${format}", "voice": ${JSON.stringify(voice)}, "music": "music/marimba-loop.wav".
Do not create or edit any other file. When done, reply with just the title.`,

	animate: ({slug}) => `Animate the code-animated YouTube Short in src/stories/${slug}/.

story.json has the script and visual notes. timeline.json has the generated scene and word timings. Do not edit either file.

1. Read ${SKILL} (sections "3. Animate" and "4. Check"), ${REF}/component-library.md and ${REF}/production-rules.md.
2. Read src/stories/two-minute-rule/Story.tsx as the worked example of structure and quality. Invent this story's own visuals; don't copy its scenes. Read src/lib files only when you need an exact prop signature.
3. Write src/stories/${slug}/Story.tsx exporting \`scenes\` (one component per scene id in story.json) and \`Story\`, like the example. Sync beats to words with useScene().cue().
4. Run \`npm run typecheck\` and fix every error in your file.
5. Run \`npm run stills -- ${slug}\`, then Read out/stills/${slug}/sheet.png (one tile per scene). Fix overlaps, text in the caption band (y > 1250), empty tiles, unreadable text. At most 2 check rounds.

Only edit files inside src/stories/${slug}/ (and src/lib/props.tsx if you truly need a new generic prop).
Tools: use Read/Glob/Grep to inspect files (including timeline.json) and Write/Edit to change them. The only shell commands that work are exactly \`npm run typecheck\` and \`npm run stills -- ${slug}\`; anything else (pipes, &&, python, sed, PowerShell) is blocked, so don't try.
Reply with one short line when done.`,

	fixTypes: ({slug, errors}) => `The Short in src/stories/${slug}/ fails to typecheck. Fix src/stories/${slug}/Story.tsx so \`npm run typecheck\` passes. Change only what is needed. Use Read/Edit; the only shell command that works is \`npm run typecheck\`. Errors:

${errors.slice(0, 6000)}`,

	revise: ({slug, feedback}) => `Revise the code-animated YouTube Short in src/stories/${slug}/ based on this feedback from the creator:

"""${feedback}"""

Read ${SKILL} (section "Revising") and the reference files you need. Make the smallest change that fully addresses the feedback.
- Visual changes: edit src/stories/${slug}/Story.tsx (or generic components in src/lib/ if the feedback is about the shared style).
- Narration or voice changes: edit "say" or "voice" in src/stories/${slug}/story.json. Keep scene ids stable unless the feedback needs new scenes; Story.tsx must have one component per scene id. The app regenerates the voice and timeline.json after you finish. Don't edit timeline.json.
Then run \`npm run typecheck\` and fix errors. If you changed visuals, run \`npm run stills -- ${slug}\` and Read out/stills/${slug}/sheet.png once to verify.
Tools: Read/Glob/Grep/Write/Edit for files. The only shell commands that work are exactly \`npm run typecheck\` and \`npm run stills -- ${slug}\`; anything else is blocked.
Reply with one line describing what you changed.`,
};

const ALLOWED = {
	script: ['Read', 'Write', 'Glob', 'Grep'],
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
