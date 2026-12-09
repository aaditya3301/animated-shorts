// A one-at-a-time job queue. Rendering is CPU-heavy, so jobs never run in parallel.
// Every job is a list of steps; each step is either a Claude call or a pipeline command.
import {spawn, spawnSync} from 'node:child_process';
import {EventEmitter} from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, loadConfig, pythonBin} from '../../scripts/config.mjs';
import {runClaude} from './claude.mjs';
import {STORIES_DIR, addUsage, writeMeta} from './stories.mjs';

const JOBS_DIR = path.join(ROOT, 'data', 'jobs');
const MAX_LOG = 3000;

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
export const activeJobFor = (slug) => [...jobs.values()].find((j) => j.slug === slug && (j.status === 'running' || j.status === 'queued'));

// ------------------------------------------------------------------ step library

const STEP_LABELS = {
	script: 'Write script',
	voice: 'Record voice',
	animate: 'Animate',
	check: 'Typecheck',
	revise: 'Apply changes',
	stills: 'Preview frames',
	render: 'Render video',
};

const PLANS = {
	create: ['script', 'voice', 'animate', 'check', 'render'],
	revise: ['revise', 'voice', 'check', 'render'],
	render: ['voice', 'check', 'render'],
	revoice: ['revoice', 'check', 'render'],
	stills: ['voice', 'check', 'stills'],
};

const log = (j, line) => {
	const stamped = `[${new Date().toLocaleTimeString('en-GB', {hour12: false})}] ${line}`;
	j.log.push(stamped);
	if (j.log.length > MAX_LOG) j.log.splice(0, j.log.length - MAX_LOG);
	events.emit('log', {id: j.id, line: stamped});
};

/** Runs a pipeline command and streams its output into the job log. */
const runCmd = (j, cmd, args) =>
	new Promise((resolve) => {
		log(j, `$ ${path.basename(cmd)} ${args.join(' ')}`);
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
				// Remotion prints a progress line per frame; keep the log readable.
				if (!t || (/^(Rendered|Encoded|Rendering frames|Encoding) .*\d+\/\d+/.test(t) && !/\b(\d+)\/\1\b/.test(t))) continue;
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

const claudeStep = async (j, kind, vars) => {
	const r = await runClaude({
		kind,
		vars,
		onLog: (l) => log(j, l),
		onSpawn: (c) => (j.child = c),
	});
	j.child = null;
	if (r.usage) {
		j.usage = sumUsage(j.usage, r.usage);
		addUsage(j.slug, {...r.usage, job: j.id});
		log(j, `  tokens: ${r.usage.output.toLocaleString()} out · ${(r.usage.cacheRead + r.usage.cacheWrite + r.usage.input).toLocaleString()} in (${r.usage.turns} turns)`);
	}
	if (!r.ok) throw new Error(`Claude step failed: ${r.result}`);
	log(j, `Claude done: ${r.result.split('\n')[0].slice(0, 200)}`);
	return r;
};

const sumUsage = (a, b) => ({
	input: (a?.input || 0) + (b.input || 0),
	output: (a?.output || 0) + (b.output || 0),
	cacheRead: (a?.cacheRead || 0) + (b.cacheRead || 0),
	cacheWrite: (a?.cacheWrite || 0) + (b.cacheWrite || 0),
	costUsd: (a?.costUsd || 0) + (b.costUsd || 0),
	turns: (a?.turns || 0) + (b.turns || 0),
});

const node = process.execPath;
const STEPS = {
	script: async (j) => {
		const cfg = loadConfig();
		const lang = j.input.lang === 'hi' ? 'hi' : 'en';
		const voice = {...cfg.voice[lang], ...(j.input.voice ? {name: j.input.voice, engine: j.input.voice.includes('Neural') ? 'edge' : 'kokoro'} : {})};
		await claudeStep(j, 'script', {...j.input, slug: j.slug, voice});
		const file = path.join(STORIES_DIR, j.slug, 'story.json');
		if (!fs.existsSync(file)) throw new Error('Claude did not create story.json');
		const story = JSON.parse(fs.readFileSync(file, 'utf8'));
		if (!Array.isArray(story.scenes) || !story.scenes.length) throw new Error('story.json has no scenes');
		j.title = story.title || j.title;
		log(j, `Script: "${j.title}", ${story.scenes.length} scenes`);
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
		await claudeStep(j, 'animate', {slug: j.slug});
		if (!fs.existsSync(path.join(STORIES_DIR, j.slug, 'Story.tsx'))) throw new Error('Claude did not create Story.tsx');
	},
	revise: async (j) => {
		await claudeStep(j, 'revise', {slug: j.slug, feedback: j.input.feedback});
	},
	check: async (j) => {
		const tsc = [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit'];
		await runCmd(j, node, ['scripts/sync-stories.mjs']);
		let r = await runCmd(j, node, tsc);
		if (r.ok) return;
		log(j, 'Type errors found; asking Claude to fix them.');
		await claudeStep(j, 'fixTypes', {slug: j.slug, errors: r.out});
		r = await runCmd(j, node, tsc);
		if (!r.ok) throw new Error('Typecheck still failing. Open the story with Revise to fix it.');
	},
	stills: async (j) => {
		const r = await runCmd(j, node, ['scripts/stills.mjs', j.slug]);
		if (!r.ok) throw new Error('Preview failed');
	},
	render: async (j) => {
		const r = await runCmd(j, node, ['scripts/make.mjs', j.slug, '--skip-voice']);
		if (!r.ok) throw new Error('Render failed');
	},
};

// ------------------------------------------------------------------ queue

export const enqueue = ({type, slug, title, input = {}}) => {
	const plan = PLANS[type];
	if (!plan) throw new Error(`unknown job type ${type}`);
	const j = {
		id: crypto.randomUUID().slice(0, 8),
		type,
		slug,
		title: title || slug,
		input,
		status: 'queued',
		steps: plan.map((id) => ({id, label: STEP_LABELS[id] || 'Record voice', status: 'pending'})),
		createdAt: Date.now(),
		usage: null,
		log: [],
	};
	if (type === 'create') writeMeta(slug, {idea: input.idea, createdAt: j.createdAt, input});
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
	current = null;
	pump();
};

export const usageTotals = () => {
	const all = [...jobs.values()];
	const t = all.reduce((a, j) => (j.usage ? sumUsage(a, j.usage) : a), sumUsage(null, {}));
	return {
		...t,
		videosCreated: all.filter((j) => j.type === 'create' && j.status === 'done').length,
		jobs: all.length,
	};
};
