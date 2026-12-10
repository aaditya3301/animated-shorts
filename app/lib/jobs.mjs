// A one-at-a-time job queue. Rendering is CPU-heavy, so jobs never run in parallel.
// Every job is a list of steps; each step is either a Claude call or a pipeline command.
import {spawn, spawnSync} from 'node:child_process';
import {EventEmitter} from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, loadConfig, pythonBin} from '../../scripts/config.mjs';
import {checkCues, lintStory} from '../../scripts/lint-script.mjs';
import {runClaude} from './claude.mjs';
import {STORIES_DIR, addUsage, slugify, writeMeta} from './stories.mjs';
import {channelBrief, engineFor, getChannel, getResearch, researchFile} from './channels.mjs';
import {discover, fetchReference} from './discover.mjs';
import {collection, dataFile, readJson, writeJson} from './store.mjs';

const JOBS_DIR = dataFile('jobs'); // follows SHORTS_DATA_DIR in tests
const MAX_LOG = 3000;
export const ideas = collection('ideas');

export const events = new EventEmitter();
events.setMaxListeners(100);

const jobs = new Map();
const queue = [];
let current = null;

// ------------------------------------------------------------------ persistence

const publicJob = (j) => {
	const {log, child, ...rest} = j;
	return rest;
};
const save = (j) => {
	fs.mkdirSync(JOBS_DIR, {recursive: true});
	fs.writeFileSync(path.join(JOBS_DIR, `${j.id}.json`), JSON.stringify({...publicJob(j), log: j.log}, null, 1));
};
const emit = (j) => {
	events.emit('job', publicJob(j));
	if (j.status !== 'running') save(j);
};

export const loadJobs = () => {
	if (!fs.existsSync(JOBS_DIR)) return;
	for (const f of fs.readdirSync(JOBS_DIR).filter((x) => x.endsWith('.json'))) {
		try {
			const j = JSON.parse(fs.readFileSync(path.join(JOBS_DIR, f), 'utf8'));
			if (j.status === 'running' || j.status === 'queued') {
				j.status = 'failed';
				j.error = 'Interrupted: the app was closed while this job was running.';
			}
			jobs.set(j.id, j);
		} catch {
			/* skip corrupt file */
		}
	}
};

export const listJobs = () => [...jobs.values()].map(publicJob).sort((a, b) => b.createdAt - a.createdAt);
export const getJob = (id) => {
	const j = jobs.get(id);
	return j ? {...publicJob(j), log: j.log} : null;
};
export const activeJobFor = (slug) => [...jobs.values()].find((j) => j.slug && j.slug === slug && (j.status === 'running' || j.status === 'queued'));
export const activeJobs = () => [...jobs.values()].filter((j) => j.status === 'running' || j.status === 'queued').map(publicJob);

// ------------------------------------------------------------------ step library

const STEP_LABELS = {
	pick: 'Pick the next idea',
	script: 'Write script + hooks',
	lint: 'Check script',
	voice: 'Record voice',
	revoice: 'Re-record voice',
	animate: 'Animate',
	check: 'Typecheck',
	revise: 'Apply changes',
	stills: 'Preview frames',
	render: 'Render + QA',
	research: 'Audience research',
	ideas: 'Generate ideas',
	discover: 'Find outliers',
	reference: 'Download reference',
	transcribe: 'Transcribe',
	analyze: 'Break down',
};

const PLANS = {
	// one click on Home: take the best idea in the inbox (making new ideas only if it is empty), then the usual pipeline
	auto: ['pick', 'script', 'lint', 'voice', 'animate', 'check', 'render'],
	create: ['script', 'lint', 'voice', 'animate', 'check', 'render'],
	revise: ['revise', 'lint', 'voice', 'check', 'render'],
	render: ['voice', 'check', 'render'],
	revoice: ['revoice', 'check', 'render'],
	stills: ['voice', 'check', 'stills'],
	research: ['research'],
	ideas: ['ideas'],
	discover: ['discover'],
	breakdown: ['reference', 'transcribe', 'analyze'],
};

export const JOB_TYPES = Object.keys(PLANS);

/** Test hook. Not part of the app API. */
export const _steps = () => STEPS;

const log = (j, line) => {
	const stamped = `[${new Date().toLocaleTimeString('en-GB', {hour12: false})}] ${line}`;
	j.log.push(stamped);
	if (j.log.length > MAX_LOG) j.log.splice(0, j.log.length - MAX_LOG);
	events.emit('log', {id: j.id, line: stamped});
};

/** Runs a pipeline command and streams its output into the job log. */
const runCmd = (j, cmd, args, {quiet = false} = {}) =>
	new Promise((resolve) => {
		if (!quiet) log(j, `$ ${path.basename(cmd)} ${args.join(' ')}`);
		const child = spawn(cmd, args, {cwd: ROOT, windowsHide: true, env: {...process.env, PYTHONIOENCODING: 'utf-8', FORCE_COLOR: '0'}});
		j.child = child;
		let out = '';
		let pending = '';
		const onData = (d) => {
			const s = d.toString('utf8');
			out += s;
			pending += s;
			const parts = pending.split(/\r?\n|\r/);
			pending = parts.pop();
			for (const p of parts) {
				const t = p.replace(/\x1b\[[0-9;]*m/g, '').trimEnd();
				if (!t || quiet || (/^(Rendered|Encoded|Rendering frames|Encoding) .*\d+\/\d+/.test(t) && !/\b(\d+)\/\1\b/.test(t))) continue;
				log(j, t);
			}
		};
		child.stdout.on('data', onData);
		child.stderr.on('data', onData);
		child.on('error', (e) => resolve({ok: false, out: e.message}));
		child.on('close', (code) => {
			j.child = null;
			resolve({ok: code === 0, out});
		});
	});

const sumUsage = (a, b) => ({
	input: (a?.input || 0) + (b.input || 0),
	output: (a?.output || 0) + (b.output || 0),
	cacheRead: (a?.cacheRead || 0) + (b.cacheRead || 0),
	cacheWrite: (a?.cacheWrite || 0) + (b.cacheWrite || 0),
	costUsd: (a?.costUsd || 0) + (b.costUsd || 0),
	turns: (a?.turns || 0) + (b.turns || 0),
});

const claudeStep = async (j, kind, vars) => {
	const r = await runClaude({kind, vars, onLog: (l) => log(j, l), onSpawn: (c) => (j.child = c)});
	j.child = null;
	if (r.usage) {
		j.usage = sumUsage(j.usage, r.usage);
		if (j.slug) addUsage(j.slug, {...r.usage, job: j.id});
		log(j, `  tokens: ${r.usage.output.toLocaleString('en-US')} out · ${(r.usage.cacheRead + r.usage.cacheWrite + r.usage.input).toLocaleString('en-US')} in (${r.usage.turns} turns)`);
	}
	if (!r.ok) throw new Error(`Claude step failed: ${r.result}`);
	log(j, `Claude done: ${r.result.split('\n')[0].slice(0, 200)}`);
	return r;
};

const node = process.execPath;
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const tmpFile = (j, name) => {
	const f = dataFile('tmp', `${j.id}-${name}`);
	fs.mkdirSync(path.dirname(f), {recursive: true});
	return f;
};

const STEPS = {
	/** Picks the best unused idea for the channel. Only when the inbox is empty does it research (once) and make new ideas. */
	pick: async (j) => {
		const channel = getChannel(j.input.channel || 'main');
		const inbox = () => ideas.all().filter((i) => i.channel === channel.id && i.status === 'inbox').sort((a, b) => (b.score || 0) - (a.score || 0));
		if (!inbox().length) {
			log(j, 'The idea inbox is empty, so new ideas are made first (this only happens when it runs out).');
			j.input = {...j.input, channel: channel.id};
			if (!getResearch(channel.id)) await STEPS.research(j);
			await STEPS.ideas(j);
		}
		const idea = inbox()[0];
		if (!idea) throw new Error('No ideas are available for this channel.');
		const slug = slugify(idea.title || idea.idea);
		fs.mkdirSync(path.join(STORIES_DIR, slug), {recursive: true});
		ideas.update(idea.id, {status: 'used', slug});
		j.slug = slug;
		j.title = (idea.title || slug).slice(0, 70);
		j.input = {
			...j.input,
			idea: `${idea.title}. ${idea.idea} Suggested hook: "${idea.hook}" (${idea.hookFormula}).`,
			format: idea.format || 'story',
			lang: j.input.lang || channel.language,
			voice: j.input.voice || null,
			seconds: j.input.seconds || 45,
			ideaId: idea.id,
		};
		writeMeta(slug, {idea: j.input.idea, createdAt: j.createdAt, input: j.input, channel: channel.id});
		log(j, `Picked "${idea.title}" (score ${idea.score}). ${inbox().length} idea(s) left in the inbox.`);
	},
	script: async (j) => {
		const cfg = loadConfig();
		const channel = getChannel(j.input.channel || 'main');
		const lang = j.input.lang === 'hi' ? 'hi' : channel.language === 'hi' && !j.input.lang ? 'hi' : 'en';
		const base = channel.voice?.name && channel.language === lang ? channel.voice : cfg.voice[lang];
		const voice = {...base, ...(j.input.voice ? {name: j.input.voice} : {})};
		voice.engine = engineFor(voice.name);
		if (voice.engine === 'elevenlabs') voice.model ||= cfg.voice.elevenlabs?.model || 'eleven_multilingual_v2';
		else delete voice.model;
		const research = fs.existsSync(researchFile(channel.id)) ? rel(researchFile(channel.id)) : null;
		const reference = j.input.reference && fs.existsSync(dataFile('references', j.input.reference, 'breakdown.json')) ? rel(dataFile('references', j.input.reference, 'breakdown.json')) : null;
		await claudeStep(j, 'script', {...j.input, slug: j.slug, voice, lang, channel, channelBrief: channelBrief(channel), research, reference});
		const file = path.join(STORIES_DIR, j.slug, 'story.json');
		if (!fs.existsSync(file)) throw new Error('Claude did not create story.json');
		const story = JSON.parse(fs.readFileSync(file, 'utf8'));
		if (!Array.isArray(story.scenes) || !story.scenes.length) throw new Error('story.json has no scenes');
		j.title = story.title || j.title;
		if (!fs.existsSync(path.join(STORIES_DIR, j.slug, 'package.json'))) log(j, '! no package.json written (titles/captions) — you can add them in the Publish panel');
		log(j, `Script: "${j.title}", ${story.scenes.length} scenes, hook: "${story.hooks?.[0]?.text || story.scenes[0].say.split(/[.!?]/)[0]}"`);
	},
	lint: async (j) => {
		let r = lintStory(j.slug);
		const show = (x) => [...x.errors.map((e) => `✗ ${e.msg}`), ...x.warnings.map((w) => `! ${w.msg}`)];
		for (const l of show(r)) log(j, l);
		if (r.errors.length) {
			log(j, 'Script has errors; asking Claude to fix them.');
			await claudeStep(j, 'fixScript', {slug: j.slug, problems: show(r).join('\n')});
			r = lintStory(j.slug);
			for (const l of show(r)) log(j, l);
		}
		j.lint = {errors: r.errors.length, warnings: r.warnings.length, stats: r.stats};
		if (r.errors.some((e) => ['json', 'scenes', 'scene-id', 'say'].includes(e.code))) throw new Error('story.json is structurally invalid');
		log(j, r.errors.length ? `Continuing with ${r.errors.length} unresolved issue(s).` : `Script OK (${r.warnings.length} note(s)).`);
	},
	voice: async (j) => {
		const r = await runCmd(j, pythonBin(), ['scripts/voice.py', j.slug]);
		if (!r.ok) throw new Error('Voice step failed');
	},
	revoice: async (j) => {
		const r = await runCmd(j, pythonBin(), ['scripts/voice.py', j.slug, '--force']);
		if (!r.ok) throw new Error('Voice step failed');
	},
	animate: async (j) => {
		const story = readJson(path.join(STORIES_DIR, j.slug, 'story.json'), {});
		await claudeStep(j, 'animate', {slug: j.slug, theme: story.theme || 'paper', captionStyle: story.captionStyle || 'karaoke'});
		if (!fs.existsSync(path.join(STORIES_DIR, j.slug, 'Story.tsx'))) throw new Error('Claude did not create Story.tsx');
	},
	revise: async (j) => {
		await claudeStep(j, 'revise', {slug: j.slug, feedback: j.input.feedback});
	},
	check: async (j) => {
		const tsc = [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit'];
		await runCmd(j, node, ['scripts/sync-stories.mjs']);
		let r = await runCmd(j, node, tsc);
		const cues = () => checkCues(j.slug);
		if (r.ok && !cues().length) return;
		const problems = [r.ok ? '' : r.out, ...cues().map((w) => `cue('${w}') — the word "${w}" is not in story.json's narration any more; sync to a word that is.`)].filter(Boolean).join('\n');
		log(j, r.ok ? `Animation syncs to missing words (${cues().join(', ')}); asking Claude to fix them.` : 'Type errors found; asking Claude to fix them.');
		await claudeStep(j, 'fixTypes', {slug: j.slug, errors: problems});
		r = await runCmd(j, node, tsc);
		if (!r.ok || cues().length) throw new Error('Typecheck / cue check still failing. Open the video and use "Ask for changes" to fix it.');
	},
	stills: async (j) => {
		const r = await runCmd(j, node, ['scripts/stills.mjs', j.slug]);
		if (!r.ok) throw new Error('Preview failed');
	},
	render: async (j) => {
		const r = await runCmd(j, node, ['scripts/make.mjs', j.slug, '--skip-voice']);
		if (!r.ok) throw new Error('Render failed');
		const qa = readJson(path.join(ROOT, 'out', 'qa', j.slug, 'qa.json'));
		if (qa) j.qa = {issues: qa.checks.filter((c) => c.level !== 'ok').length};
	},
	research: async (j) => {
		const channel = getChannel(j.input.channel);
		const out = researchFile(channel.id);
		fs.mkdirSync(path.dirname(out), {recursive: true});
		await claudeStep(j, 'research', {channelBrief: channelBrief(channel), out: rel(out)});
		if (!getResearch(channel.id)) throw new Error('Research file was not written');
		j.output = {channel: channel.id};
	},
	ideas: async (j) => {
		const channel = getChannel(j.input.channel);
		const out = tmpFile(j, 'ideas.json');
		const research = fs.existsSync(researchFile(channel.id)) ? rel(researchFile(channel.id)) : null;
		const refs = (j.input.references || []).map((id) => rel(dataFile('references', id, 'breakdown.json'))).filter((p) => fs.existsSync(path.join(ROOT, p)));
		await claudeStep(j, 'ideas', {channelBrief: channelBrief(channel), research, out: rel(out), count: j.input.count || 12, references: refs.join(', ')});
		const list = readJson(out);
		if (!Array.isArray(list) || !list.length) throw new Error('No ideas were written');
		const added = list.map((it) =>
			ideas.insert({
				channel: channel.id,
				status: 'inbox',
				title: String(it.title || it.hook || 'Untitled').slice(0, 120),
				idea: String(it.idea || '').slice(0, 1200),
				format: it.format || 'story',
				pillar: it.pillar || '',
				hook: it.hook || '',
				hookFormula: it.hookFormula || '',
				hookText: it.hookText || '',
				viewer: it.viewer || '',
				scores: it.scores || {},
				score: ['ctr', 'retention', 'payoff', 'wow'].reduce((a, k) => a + (Number(it.scores?.[k]) || 0), 0),
				why: it.why || '',
				source: j.input.references?.length ? 'reference' : 'research',
			}),
		);
		fs.rmSync(out, {force: true});
		j.output = {added: added.length};
		log(j, `Added ${added.length} ideas to the inbox.`);
	},
	discover: async (j) => {
		const r = await discover({query: j.input.query, perTag: j.input.perTag || 30, log: (l) => log(j, l)});
		j.output = {discovery: r.id, count: r.items.length};
	},
	reference: async (j) => {
		const r = await fetchReference({url: j.input.url, log: (l) => log(j, l)});
		j.output = {reference: r.id};
		j.title = r.info.title || j.title;
		writeJson(dataFile('references', r.id, 'meta.json'), {id: r.id, url: j.input.url, title: r.info.title, channel: r.info.channel, views: r.info.view_count, subs: r.info.channel_follower_count, duration: r.info.duration, at: Date.now()});
	},
	transcribe: async (j) => {
		const id = j.output.reference;
		const dir = dataFile('references', id);
		const video = fs.readdirSync(dir).find((f) => /^video\.(mp4|webm|mkv)$/.test(f));
		const wav = path.join(dir, 'audio.wav');
		await runCmd(j, 'ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, video), '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav], {quiet: true});
		const info = readJson(path.join(dir, 'video.info.json'), {});
		const cols = 5;
		const rows = Math.max(1, Math.ceil(Math.ceil(info.duration || 30) / cols));
		await runCmd(j, 'ffmpeg', ['-v', 'error', '-y', '-i', path.join(dir, video), '-vf', `fps=1,scale=216:384,tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '4', path.join(dir, 'sheet.jpg')], {quiet: true});
		const cfg = loadConfig();
		const model = cfg.whisper?.multilingual || cfg.whisper?.model;
		const bin = cfg.whisper?.bin || 'whisper-cli';
		const lang = /\.en[.-]/.test(path.basename(model || '')) ? 'en' : 'auto';
		const r = await runCmd(j, bin, ['-m', model, '-f', wav, '-l', lang, '-oj', '-of', path.join(dir, 'whisper'), '-np', '-t', '4'], {quiet: true});
		let lines = [];
		if (r.ok) {
			const w = readJson(path.join(dir, 'whisper.json'), {});
			lines = (w.transcription || []).map((s) => `[${(s.offsets.from / 1000).toFixed(1)}–${(s.offsets.to / 1000).toFixed(1)}] ${s.text.trim()}`);
		} else log(j, '! whisper.cpp unavailable; breakdown will use visuals and title only');
		fs.writeFileSync(path.join(dir, 'transcript.txt'), lines.join('\n') || '(no transcript)');
		log(j, `Transcript: ${lines.length} segments`);
	},
	analyze: async (j) => {
		const id = j.output.reference;
		const dir = dataFile('references', id);
		const meta = readJson(path.join(dir, 'meta.json'), {});
		await claudeStep(j, 'breakdown', {
			transcript: rel(path.join(dir, 'transcript.txt')),
			sheet: rel(path.join(dir, 'sheet.jpg')),
			info: `"${meta.title}" by ${meta.channel}, ${meta.views?.toLocaleString('en-US')} views, ${meta.subs?.toLocaleString('en-US')} subscribers, ${meta.duration}s`,
			out: rel(path.join(dir, 'breakdown.json')),
		});
		if (!readJson(path.join(dir, 'breakdown.json'))) throw new Error('Breakdown was not written');
	},
};

// ------------------------------------------------------------------ queue

export const enqueue = ({type, slug = null, title, input = {}}) => {
	const plan = PLANS[type];
	if (!plan) throw new Error(`unknown job type ${type}`);
	const j = {
		id: crypto.randomUUID().slice(0, 8),
		type,
		slug,
		title: title || slug || type,
		input,
		status: 'queued',
		steps: plan.map((id) => ({id, label: STEP_LABELS[id] || id, status: 'pending'})),
		createdAt: Date.now(),
		usage: null,
		output: {},
		log: [],
	};
	if (type === 'create') writeMeta(slug, {idea: input.idea, createdAt: j.createdAt, input, channel: input.channel || 'main'});
	jobs.set(j.id, j);
	queue.push(j.id);
	emit(j);
	pump();
	return publicJob(j);
};

export const cancel = (id) => {
	const j = jobs.get(id);
	if (!j) return false;
	if (j.status === 'queued') {
		queue.splice(queue.indexOf(id), 1);
		j.status = 'cancelled';
		j.endedAt = Date.now();
		emit(j);
		return true;
	}
	if (j.status === 'running') {
		j.cancelRequested = true;
		if (j.child?.pid) {
			if (process.platform === 'win32') spawnSync('taskkill', ['/pid', String(j.child.pid), '/T', '/F'], {windowsHide: true});
			else j.child.kill('SIGTERM');
		}
		return true;
	}
	return false;
};

const pump = async () => {
	if (current || !queue.length) return;
	const j = jobs.get(queue.shift());
	current = j;
	j.status = 'running';
	j.startedAt = Date.now();
	emit(j);
	try {
		for (const s of j.steps) {
			if (j.cancelRequested) throw new Error('Cancelled');
			s.status = 'running';
			s.startedAt = Date.now();
			emit(j);
			log(j, `── ${s.label}`);
			await STEPS[s.id](j);
			if (j.cancelRequested) throw new Error('Cancelled');
			s.status = 'done';
			s.endedAt = Date.now();
			emit(j);
		}
		j.status = 'done';
		log(j, 'Finished.');
	} catch (e) {
		const step = j.steps.find((s) => s.status === 'running');
		if (step) {
			step.status = 'failed';
			step.endedAt = Date.now();
		}
		j.status = j.cancelRequested ? 'cancelled' : 'failed';
		j.error = j.cancelRequested ? 'Cancelled by you.' : e.message;
		log(j, j.cancelRequested ? 'Cancelled.' : `Error: ${e.message}`);
	}
	j.endedAt = Date.now();
	emit(j);
	events.emit('stories');
	events.emit('done', publicJob(j));
	current = null;
	pump();
};

export const usageTotals = () => {
	const all = [...jobs.values()];
	const t = all.reduce((a, j) => (j.usage ? sumUsage(a, j.usage) : a), sumUsage(null, {}));
	const since = Date.now() - 86400000;
	const today = all.filter((j) => j.createdAt > since).reduce((a, j) => (j.usage ? sumUsage(a, j.usage) : a), sumUsage(null, {}));
	return {...t, today, videosCreated: all.filter((j) => j.type === 'create' && j.status === 'done').length, jobs: all.length};
};
