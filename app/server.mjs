// Animated Shorts — local web app.
//   npm start            (opens http://127.0.0.1:4321)
//   npm start -- --no-open --port 5000
// Binds to 127.0.0.1 only. Node built-ins, no framework, no build step.
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {ROOT, loadConfig, loadLocalConfig, pythonBin, saveLocalConfig} from '../scripts/config.mjs';
import {checks} from '../scripts/system.mjs';
import {activeJobFor, cancel, enqueue, events, getJob, listJobs, loadJobs, usageTotals} from './lib/jobs.mjs';
import {deleteStory, isSlug, listStories, slugify, storyDetail} from './lib/stories.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : undefined;
};
const PORT = Number(flag('--port') || process.env.PORT || loadConfig().app?.port || 4321);
const HOST = '127.0.0.1';
const WEB = path.join(ROOT, 'app', 'web');

const VOICES = {
	en: [
		{id: 'af_heart', label: 'Heart — warm female (US)', engine: 'kokoro'},
		{id: 'af_bella', label: 'Bella — bright female (US)', engine: 'kokoro'},
		{id: 'af_nicole', label: 'Nicole — soft female (US)', engine: 'kokoro'},
		{id: 'am_michael', label: 'Michael — calm male (US)', engine: 'kokoro'},
		{id: 'am_fenrir', label: 'Fenrir — deep male (US)', engine: 'kokoro'},
		{id: 'am_puck', label: 'Puck — playful male (US)', engine: 'kokoro'},
		{id: 'bf_emma', label: 'Emma — female (UK)', engine: 'kokoro'},
		{id: 'bm_george', label: 'George — male (UK)', engine: 'kokoro'},
	],
	hi: [
		{id: 'hi-IN-SwaraNeural', label: 'Swara — female (Hindi, online)', engine: 'edge'},
		{id: 'hi-IN-MadhurNeural', label: 'Madhur — male (Hindi, online)', engine: 'edge'},
		{id: 'hf_alpha', label: 'Alpha — female (Hindi, offline)', engine: 'kokoro'},
		{id: 'hm_omega', label: 'Omega — male (Hindi, offline)', engine: 'kokoro'},
	],
};

// ------------------------------------------------------------------ helpers

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.mp4': 'video/mp4',
	'.wav': 'audio/wav',
	'.json': 'application/json',
	'.ico': 'image/x-icon',
};

const send = (res, code, body, type = 'application/json') => {
	const data = type === 'application/json' ? JSON.stringify(body) : body;
	res.writeHead(code, {'content-type': type, 'cache-control': 'no-store'});
	res.end(data);
};
const fail = (res, code, message) => send(res, code, {error: message});

const readBody = (req) =>
	new Promise((resolve, reject) => {
		let b = '';
		req.on('data', (c) => {
			b += c;
			if (b.length > 1e6) reject(new Error('body too large'));
		});
		req.on('end', () => {
			try {
				resolve(b ? JSON.parse(b) : {});
			} catch {
				reject(new Error('invalid JSON'));
			}
		});
	});

/** Serves a file with HTTP Range support (needed for video seeking). */
const serveFile = (req, res, file) => {
	let st;
	try {
		st = fs.statSync(file);
	} catch {
		return fail(res, 404, 'not found');
	}
	if (!st.isFile()) return fail(res, 404, 'not found');
	const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
	const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
	if (range) {
		const start = range[1] ? Number(range[1]) : 0;
		const end = range[2] ? Math.min(Number(range[2]), st.size - 1) : st.size - 1;
		res.writeHead(206, {'content-type': type, 'content-range': `bytes ${start}-${end}/${st.size}`, 'accept-ranges': 'bytes', 'content-length': end - start + 1});
		return fs.createReadStream(file, {start, end}).pipe(res);
	}
	res.writeHead(200, {'content-type': type, 'content-length': st.size, 'accept-ranges': 'bytes', 'cache-control': 'no-cache'});
	fs.createReadStream(file).pipe(res);
};

/** Only files under out/ and public/ are exposed. */
const safeFile = (rel) => {
	const abs = path.resolve(ROOT, decodeURIComponent(rel));
	const ok = ['out', 'public'].some((d) => abs.startsWith(path.join(ROOT, d) + path.sep));
	return ok ? abs : null;
};

const openExternal = (target, reveal = false) => {
	if (process.platform === 'win32') {
		if (reveal) spawn('explorer', [`/select,${target}`], {detached: true, windowsHide: true}).unref();
		else spawn('cmd', ['/c', 'start', '""', target], {detached: true, windowsHide: true}).unref();
	} else if (process.platform === 'darwin') {
		spawn('open', reveal ? ['-R', target] : [target], {detached: true}).unref();
	} else {
		spawn('xdg-open', [reveal ? path.dirname(target) : target], {detached: true}).unref();
	}
};

let studio = null;
const startStudio = () => {
	if (studio && studio.exitCode === null) return;
	studio = spawn(process.execPath, [path.join(ROOT, 'node_modules/@remotion/cli/remotion-cli.js'), 'studio', 'src/index.ts', '--no-open', '--port', '3000'], {
		cwd: ROOT,
		windowsHide: true,
		stdio: 'ignore',
	});
};

const sampleCache = new Map();
const voiceSample = (voice) =>
	new Promise((resolve, reject) => {
		const all = [...VOICES.en, ...VOICES.hi];
		const v = all.find((x) => x.id === voice);
		if (!v) return reject(new Error('unknown voice'));
		const file = path.join(ROOT, 'out', 'samples', `${voice}.wav`);
		const url = `/files/out/samples/${voice}.wav`;
		if (fs.existsSync(file)) return resolve(url);
		if (sampleCache.has(voice)) return sampleCache.get(voice).then(resolve, reject);
		const lang = VOICES.hi.includes(v) ? 'hi' : 'en-us';
		const p = new Promise((ok, no) => {
			const c = spawn(pythonBin(), ['scripts/voice.py', '--sample', voice, '--engine', v.engine, '--lang', lang], {cwd: ROOT, windowsHide: true, env: {...process.env, PYTHONIOENCODING: 'utf-8'}});
			c.on('close', (code) => (code === 0 && fs.existsSync(file) ? ok(url) : no(new Error('voice sample failed'))));
			c.on('error', no);
		});
		sampleCache.set(voice, p);
		p.finally(() => sampleCache.delete(voice)).then(resolve, reject);
	});

// ------------------------------------------------------------------ routes

const routes = [
	['GET', /^\/api\/stories$/, () => listStories().map((s) => ({...s, job: activeJobFor(s.slug)?.id || null}))],
	[
		'GET',
		/^\/api\/stories\/([a-z0-9-]+)$/,
		(_, [slug]) => {
			const d = storyDetail(slug);
			if (!d) throw Object.assign(new Error('story not found'), {code: 404});
			return {...d, job: activeJobFor(slug)?.id || null, jobs: listJobs().filter((j) => j.slug === slug).slice(0, 10)};
		},
	],
	[
		'POST',
		/^\/api\/videos$/,
		async (body) => {
			const idea = String(body.idea || '').trim();
			if (idea.length < 8) throw Object.assign(new Error('Describe the idea in a sentence or two.'), {code: 400});
			if (idea.length > 2000) throw Object.assign(new Error('Keep the idea under 2000 characters.'), {code: 400});
			const formats = ['story', 'life-hack', 'explainer', 'build', 'myth-vs-fact'];
			const input = {
				idea,
				format: formats.includes(body.format) ? body.format : 'story',
				lang: body.lang === 'hi' ? 'hi' : 'en',
				voice: [...VOICES.en, ...VOICES.hi].some((v) => v.id === body.voice) ? body.voice : null,
				seconds: [30, 45, 60].includes(Number(body.seconds)) ? Number(body.seconds) : 45,
				character: String(body.character || '').replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 30) || null,
			};
			const slug = slugify(idea);
			fs.mkdirSync(path.join(ROOT, 'src', 'stories', slug), {recursive: true});
			return enqueue({type: 'create', slug, title: idea.slice(0, 70), input});
		},
	],
	[
		'POST',
		/^\/api\/stories\/([a-z0-9-]+)\/(render|revoice|stills|revise)$/,
		async (body, [slug, action]) => {
			const d = storyDetail(slug);
			if (!d) throw Object.assign(new Error('story not found'), {code: 404});
			if (activeJobFor(slug)) throw Object.assign(new Error('This video already has a job running.'), {code: 409});
			if (action !== 'revise' && !d.hasCode) throw Object.assign(new Error('This story has no animation yet. Use Revise to ask Claude to animate it.'), {code: 400});
			if (action === 'revise') {
				const feedback = String(body.feedback || '').trim();
				if (feedback.length < 3) throw Object.assign(new Error('Write what you want changed.'), {code: 400});
				return enqueue({type: 'revise', slug, title: d.title, input: {feedback: feedback.slice(0, 3000)}});
			}
			return enqueue({type: action, slug, title: d.title});
		},
	],
	[
		'DELETE',
		/^\/api\/stories\/([a-z0-9-]+)$/,
		(_, [slug]) => {
			if (!isSlug(slug) || !storyDetail(slug)) throw Object.assign(new Error('story not found'), {code: 404});
			if (activeJobFor(slug)) throw Object.assign(new Error('Cancel the running job first.'), {code: 409});
			deleteStory(slug);
			spawnSync(process.execPath, ['scripts/sync-stories.mjs'], {cwd: ROOT, windowsHide: true});
			events.emit('stories');
			return {ok: true};
		},
	],
	[
		'POST',
		/^\/api\/stories\/([a-z0-9-]+)\/reveal$/,
		(_, [slug]) => {
			const video = path.join(ROOT, 'out', `${slug}.mp4`);
			openExternal(fs.existsSync(video) ? video : path.join(ROOT, 'src', 'stories', slug), true);
			return {ok: true};
		},
	],
	[
		'POST',
		/^\/api\/studio$/,
		() => {
			startStudio();
			return {url: 'http://localhost:3000'};
		},
	],
	['GET', /^\/api\/jobs$/, () => listJobs()],
	[
		'GET',
		/^\/api\/jobs\/([a-z0-9]+)$/,
		(_, [id]) => getJob(id) ?? Promise.reject(Object.assign(new Error('job not found'), {code: 404})),
	],
	['POST', /^\/api\/jobs\/([a-z0-9]+)\/cancel$/, (_, [id]) => ({ok: cancel(id)})],
	['GET', /^\/api\/system$/, () => ({checks: checks(), platform: process.platform})],
	['GET', /^\/api\/voices$/, () => VOICES],
	['POST', /^\/api\/voices\/sample$/, async (body) => ({url: await voiceSample(String(body.voice || ''))})],
	['GET', /^\/api\/usage$/, () => usageTotals()],
	['GET', /^\/api\/settings$/, () => ({config: loadConfig(), local: loadLocalConfig()})],
	[
		'PUT',
		/^\/api\/settings$/,
		(body) => {
			const patch = {};
			const v = body.voice || {};
			const pick = (lang) => {
				const opts = VOICES[lang];
				const name = v[lang]?.name;
				const found = opts.find((o) => o.id === name);
				if (!found) return undefined;
				const speed = Math.min(1.4, Math.max(0.7, Number(v[lang]?.speed) || 1));
				return {engine: found.engine, name: found.id, speed};
			};
			const en = pick('en');
			const hi = pick('hi');
			if (en || hi) patch.voice = {...(en && {en}), ...(hi && {hi})};
			if (body.whisper) patch.whisper = {bin: String(body.whisper.bin || '').slice(0, 400), model: String(body.whisper.model || '').slice(0, 400)};
			if (body.render) patch.render = {concurrency: Math.max(0, Math.min(16, Number(body.render.concurrency) || 0)), crf: Math.max(12, Math.min(30, Number(body.render.crf) || 18))};
			if (body.claude?.bin) patch.claude = {bin: String(body.claude.bin).slice(0, 400)};
			// The model stays Sonnet; it is not configurable from the UI.
			return {config: saveLocalConfig(patch)};
		},
	],
];

const server = http.createServer(async (req, res) => {
	try {
		const u = new URL(req.url, `http://${HOST}`);
		const p = u.pathname;

		// Reject cross-site requests to the API (the app only talks to itself).
		const origin = req.headers.origin;
		if (origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return fail(res, 403, 'forbidden origin');

		if (p === '/api/events') {
			res.writeHead(200, {'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive'});
			res.write('retry: 2000\n\n');
			const on = (type) => (data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data ?? {})}\n\n`);
			const handlers = {job: on('job'), log: on('log'), stories: on('stories')};
			for (const [k, h] of Object.entries(handlers)) events.on(k, h);
			const ping = setInterval(() => res.write(': ping\n\n'), 20000);
			req.on('close', () => {
				clearInterval(ping);
				for (const [k, h] of Object.entries(handlers)) events.off(k, h);
			});
			return;
		}

		if (p.startsWith('/api/')) {
			for (const [method, re, handler] of routes) {
				const m = p.match(re);
				if (!m || req.method !== method) continue;
				const body = ['POST', 'PUT'].includes(req.method) ? await readBody(req) : {};
				const out = await handler(body, m.slice(1));
				if (/stories|videos/.test(p) && req.method !== 'GET') events.emit('stories');
				return send(res, 200, out);
			}
			return fail(res, 404, 'no such endpoint');
		}

		if (p.startsWith('/files/')) {
			const f = safeFile(p.slice('/files/'.length));
			return f ? serveFile(req, res, f) : fail(res, 403, 'forbidden');
		}

		const rel = p === '/' ? 'index.html' : p.slice(1);
		const f = path.resolve(WEB, rel);
		if (f.startsWith(WEB + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(req, res, f);
		return serveFile(req, res, path.join(WEB, 'index.html')); // SPA fallback
	} catch (e) {
		fail(res, e.code && Number.isInteger(e.code) ? e.code : 500, e.message || 'error');
	}
});

// ------------------------------------------------------------------ boot

const boot = async () => {
	const missing = checks().filter((c) => c.required && !c.ok);
	if (missing.some((c) => ['python', 'kokoro', 'sounds'].includes(c.id))) {
		console.log('First run: setting things up (Python packages, voice model, sounds)…');
		const {setup} = await import('../scripts/setup.mjs');
		await setup();
	}
	for (const c of checks().filter((x) => x.required && !x.ok)) console.warn(`! ${c.label}: ${c.fix}`);
	loadJobs();
	server.listen(PORT, HOST, () => {
		const url = `http://${HOST}:${PORT}`;
		console.log(`\n  Animated Shorts is running at ${url}\n  Press Ctrl+C to stop.\n`);
		if (!argv.includes('--no-open')) openExternal(url);
	});
	server.on('error', (e) => {
		console.error(e.code === 'EADDRINUSE' ? `Port ${PORT} is busy. Try: npm start -- --port ${PORT + 1}` : e.message);
		process.exit(1);
	});
};
const shutdown = () => {
	if (studio && studio.exitCode === null) studio.kill();
	process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
boot();
