// Animated Shorts — local web app (started by app/boot.mjs via `npm start`).
// Binds to 127.0.0.1 only. Node built-ins, no framework, no build step.
import {spawn, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {ROOT, loadConfig, loadLocalConfig, pythonBin, saveLocalConfig} from '../scripts/config.mjs';
import {checks} from '../scripts/system.mjs';
import {lintStory} from '../scripts/lint-script.mjs';
import {activeJobFor, activeJobs, cancel, enqueue, events, getJob, ideas, listJobs, loadJobs, usageTotals} from './lib/jobs.mjs';
import {deleteStory, isSlug, listStories, readMeta, slugify, storyDetail, writeMeta} from './lib/stories.mjs';
import {CAPTIONS, FORMATS, THEMES, deleteChannel, engineFor, getChannel, getResearch, listChannels, saveChannel} from './lib/channels.mjs';
import {getDiscovery, listDiscoveries} from './lib/discover.mjs';
import {accounts, brandAccounts, cancelPost, posts, pubEvents, publicFileFor, readPackage, reschedule, retryPost, schedule, setServerPort, startScheduler, tick} from './lib/publish.mjs';
import {accountHealth, diagnose, getAnalytics, startAnalytics, syncAll} from './lib/analytics.mjs';
import {dmLog, pollComments, startAutomations} from './lib/automations.mjs';
import {dataFile, readJson, writeJson} from './lib/store.mjs';
import * as yt from './lib/platforms/youtube.mjs';
import * as ig from './lib/platforms/instagram.mjs';
import * as el from './lib/elevenlabs.mjs';
import {withAccount} from './lib/account.mjs';

const argv = process.argv.slice(2);
const flag = (name) => {
	const i = argv.indexOf(name);
	return i >= 0 ? argv[i + 1] : undefined;
};
const PORT = Number(flag('--port') || process.env.PORT || loadConfig().app?.port || 4321);
const HOST = '127.0.0.1';
const WEB = path.join(ROOT, 'app', 'web');
const REDIRECT = `http://127.0.0.1:${PORT}/oauth/youtube/callback`;
setServerPort(PORT);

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
		{id: 'af_heart:0.6+am_michael:0.4', label: 'Blend — Heart × Michael (unique)', engine: 'kokoro'},
		{id: 'af_bella:0.5+bf_emma:0.5', label: 'Blend — Bella × Emma (unique)', engine: 'kokoro'},
	],
	hi: [
		{id: 'hi-IN-SwaraNeural', label: 'Swara — female (Hindi, online)', engine: 'edge'},
		{id: 'hi-IN-MadhurNeural', label: 'Madhur — male (Hindi, online)', engine: 'edge'},
		{id: 'hf_alpha', label: 'Alpha — female (Hindi, offline)', engine: 'kokoro'},
		{id: 'hm_omega', label: 'Omega — male (Hindi, offline)', engine: 'kokoro'},
	],
};
/** Built-in voices plus, when ElevenLabs is connected, the account's ElevenLabs voices (listed first). */
const getVoices = async () => {
	const cloud = await el.listVoices();
	return {
		en: [...cloud.filter((v) => v.lang !== 'hi'), ...VOICES.en],
		hi: [...cloud.filter((v) => v.lang === 'hi'), ...VOICES.hi],
		elevenlabs: {connected: !!el.apiKey(), models: el.MODELS, defaultModel: el.DEFAULT_MODEL},
	};
};
const findVoice = async (id) => {
	const v = await getVoices();
	return [...v.en, ...v.hi].find((x) => x.id === id) || null;
};
const voiceLabel = (voice) => {
	const id = voice?.name;
	if (!id) return null;
	const all = [...el.cachedVoices(), ...VOICES.en, ...VOICES.hi];
	return all.find((x) => x.id === id)?.label || id;
};

// ------------------------------------------------------------------ helpers

const MIME = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.webm': 'audio/webm', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.ico': 'image/x-icon'};
const send = (res, code, body, type = 'application/json') => {
	res.writeHead(code, {'content-type': type, 'cache-control': 'no-store'});
	res.end(type === 'application/json' ? JSON.stringify(body) : body);
};
const fail = (res, code, message) => send(res, code, {error: message});
const bad = (msg, code = 400) => Object.assign(new Error(msg), {code});

const readRaw = (req, limit) =>
	new Promise((resolve, reject) => {
		const chunks = [];
		let n = 0;
		req.on('data', (c) => {
			n += c.length;
			if (n > limit) reject(bad('upload too large', 413));
			else chunks.push(c);
		});
		req.on('end', () => resolve(Buffer.concat(chunks)));
		req.on('error', reject);
	});
const readBody = async (req) => {
	const b = (await readRaw(req, 2e6)).toString('utf8');
	try {
		return b ? JSON.parse(b) : {};
	} catch {
		throw bad('invalid JSON');
	}
};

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

/** Only files under out/, public/ and data/references|research are exposed. */
const safeFile = (rel) => {
	const abs = path.resolve(ROOT, decodeURIComponent(rel));
	const allowed = [path.join(ROOT, 'out'), path.join(ROOT, 'public'), path.join(ROOT, 'data', 'references'), path.join(ROOT, 'data', 'research')];
	return allowed.some((d) => abs.startsWith(d + path.sep)) ? abs : null;
};
const fileUrl = (abs) => '/files/' + path.relative(ROOT, abs).split(path.sep).map(encodeURIComponent).join('/');

const openExternal = (target, reveal = false) => {
	if (process.platform === 'win32') {
		if (reveal) spawn('explorer', [`/select,${target}`], {detached: true, windowsHide: true}).unref();
		else spawn('cmd', ['/c', 'start', '""', target], {detached: true, windowsHide: true}).unref();
	} else if (process.platform === 'darwin') spawn('open', reveal ? ['-R', target] : [target], {detached: true}).unref();
	else spawn('xdg-open', [reveal ? path.dirname(target) : target], {detached: true}).unref();
};

let studio = null;
const startStudio = () => {
	if (studio && studio.exitCode === null) return;
	studio = spawn(process.execPath, [path.join(ROOT, 'node_modules/@remotion/cli/remotion-cli.js'), 'studio', 'src/index.ts', '--no-open', '--port', '3000'], {cwd: ROOT, windowsHide: true, stdio: 'ignore'});
};

const sampleName = (v) => v.replace(/[^A-Za-z0-9_.-]/g, '_');
const sampleJobs = new Map();
const voiceSample = async (voice) => {
	const v = await findVoice(voice);
	if (!v) throw bad('unknown voice');
	if (v.engine === 'elevenlabs') {
		// ElevenLabs' own preview clip: free, no credits used.
		const file = path.join(ROOT, 'out', 'samples', `el_${v.voiceId}.mp3`);
		if (!fs.existsSync(file)) await el.savePreview(v, file);
		return fileUrl(file);
	}
	const file = path.join(ROOT, 'out', 'samples', `${sampleName(voice)}.wav`);
	const url = fileUrl(file);
	if (fs.existsSync(file)) return url;
	if (!sampleJobs.has(voice)) {
		const lang = VOICES.hi.includes(v) ? 'hi' : 'en-us';
		const p = new Promise((ok, no) => {
			const c = spawn(pythonBin(), ['scripts/voice.py', '--sample', voice, '--engine', v.engine, '--lang', lang], {cwd: ROOT, windowsHide: true, env: {...process.env, PYTHONIOENCODING: 'utf-8'}});
			c.on('close', (code) => (code === 0 && fs.existsSync(file) ? ok(url) : no(bad('voice sample failed', 500))));
			c.on('error', no);
		}).finally(() => sampleJobs.delete(voice));
		sampleJobs.set(voice, p);
	}
	return sampleJobs.get(voice);
};

const storyDir = (slug) => path.join(ROOT, 'src', 'stories', slug);
const needSlug = (slug) => {
	if (!isSlug(slug) || !fs.existsSync(storyDir(slug))) throw bad('story not found', 404);
	return slug;
};

const fullStory = (slug) => {
	const d = storyDetail(slug);
	if (!d) throw bad('story not found', 404);
	const story = readJson(path.join(storyDir(slug), 'story.json'), {});
	const qa = readJson(path.join(ROOT, 'out', 'qa', slug, 'qa.json'));
	const recDir = path.join(ROOT, 'public', 'stories', slug, 'recorded');
	const recordings = fs.existsSync(recDir) ? Object.fromEntries(fs.readdirSync(recDir).map((f) => [f.replace(/\.[^.]+$/, ''), fileUrl(path.join(recDir, f))])) : {};
	return {
		...d,
		job: activeJobFor(slug)?.id || null,
		jobs: listJobs().filter((j) => j.slug === slug).slice(0, 10),
		meta: readMeta(slug),
		storyMeta: {hookText: story.hookText || '', theme: story.theme || 'paper', captionStyle: story.captionStyle || '', hooks: story.hooks || [], format: story.format, cast: story.cast || [], sources: story.sources || []},
		package: readPackage(slug),
		lint: d.hasScript ? lintStory(slug) : null,
		qa: qa ? {...qa, sheetUrl: qa.sheet ? fileUrl(path.join(ROOT, qa.sheet)) : null, firstUrl: qa.first ? fileUrl(path.join(ROOT, qa.first)) : null} : null,
		posts: posts.all().filter((p) => p.slug === slug),
		recordings,
		voiceLabel: voiceLabel(story.voice),
	};
};

const UPCOMING = ['scheduled', 'uploading', 'publishing', 'queued-on-platform'];
const DAY = 86400000;
const latestMetrics = (p) => getAnalytics(p.id).snapshots.at(-1)?.metrics || {};
/** The brand kit logo (npm run brand) if one was made for this brand name. */
const brandLogo = (name) => {
	const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
	const f = path.join(ROOT, 'out', 'brand', slug, 'logo.png');
	return fs.existsSync(f) ? fileUrl(f) : null;
};
const viewsOf = (list) => list.reduce((a, p) => a + (latestMetrics(p).views || 0), 0);

/** Views gained per day over the last `days` days, from the analytics snapshots of these posts. */
const dailyViews = (list, days = 14) => {
	const series = list.map((p) => getAnalytics(p.id).snapshots.map((x) => [x.at, x.metrics?.views || 0]));
	const totalAt = (t) => series.reduce((a, snaps) => a + snaps.filter(([at]) => at <= t).reduce((m, [, v]) => Math.max(m, v), 0), 0);
	const end = new Date();
	end.setHours(23, 59, 59, 999);
	const out = [];
	for (let i = days - 1; i >= 0; i--) {
		const t = end.getTime() - i * DAY;
		out.push({day: new Date(t).toISOString().slice(0, 10), views: Math.max(0, totalAt(t) - totalAt(t - DAY))});
	}
	return out;
};

const brandSummary = (c, {stories, allPosts, acc, jobs}) => {
	const now = Date.now();
	const ps = allPosts.filter((p) => (p.channel || 'main') === c.id);
	const st = stories.filter((x) => x.channel === c.id);
	const taken = new Set(ps.filter((p) => !['failed', 'cancelled'].includes(p.status)).map((p) => p.slug));
	const published = ps.filter((p) => p.status === 'published');
	const upcoming = ps.filter((p) => UPCOMING.includes(p.status)).sort((x, y) => x.scheduledAt - y.scheduledAt);
	const a = acc.brands.find((x) => x.id === c.id) || {};
	return {
		id: c.id,
		name: c.name,
		niche: c.niche,
		theme: c.theme,
		language: c.language,
		slots: c.posting.slots,
		timezone: c.posting.timezone,
		logo: brandLogo(c.name),
		youtube: {connected: !!a.youtube?.connected, title: a.youtube?.channel?.title || null, thumbnail: a.youtube?.channel?.thumbnail || null, missingScopes: a.youtube?.missingScopes || []},
		instagram: {connected: !!a.instagram?.connected, username: a.instagram?.username || null, daysLeft: a.instagram?.daysLeft ?? null},
		ideas: ideas.all().filter((i) => i.channel === c.id && i.status === 'inbox').length,
		videos: st.length,
		ready: st.filter((x) => x.status === 'rendered' && !taken.has(x.slug)).length,
		making: jobs.filter((j) => ['auto', 'create'].includes(j.type) && (j.input?.channel || 'main') === c.id).length,
		scheduled: upcoming.length,
		nextPost: upcoming[0] ? {at: upcoming[0].scheduledAt, title: upcoming[0].title, platform: upcoming[0].platform} : null,
		published: published.length,
		views: viewsOf(published),
		views7: viewsOf(published.filter((p) => (p.publishedAt || 0) > now - 7 * DAY)),
		failed: ps.filter((p) => p.status === 'failed').length,
	};
};

const context = async () => ({stories: listStories(), allPosts: posts.all(), acc: await accounts(), jobs: activeJobs()});

const dashboard = async () => {
	const ctx = await context();
	const brands = listChannels().map((c) => brandSummary(c, ctx));
	const name = Object.fromEntries(brands.map((b) => [b.id, b.name]));
	const published = ctx.allPosts.filter((p) => p.status === 'published');
	const alerts = [];
	for (const b of brands) {
		if (b.instagram.connected && b.instagram.daysLeft != null && b.instagram.daysLeft < 10) alerts.push(`${b.name}: Instagram login expires in ${b.instagram.daysLeft} days. Refresh it on the brand page.`);
		if (b.failed) alerts.push(`${b.name}: ${b.failed} post(s) failed. See Publish.`);
		if (b.youtube.connected && b.youtube.missingScopes.length) alerts.push(`${b.name}: YouTube is missing permissions. Reconnect it and tick every box.`);
	}
	if (ctx.acc.dryRun) alerts.push('Dry-run mode is on: nothing is really posted (Settings → Publishing).');
	const sum = (k) => brands.reduce((a, b) => a + (typeof k === 'function' ? k(b) : b[k]), 0);
	return {
		totals: {
			brands: brands.length,
			youtube: sum((b) => (b.youtube.connected ? 1 : 0)),
			instagram: sum((b) => (b.instagram.connected ? 1 : 0)),
			views: sum('views'),
			views7: sum('views7'),
			published: sum('published'),
			scheduled: sum('scheduled'),
			ready: sum('ready'),
			making: sum('making'),
			ideas: sum('ideas'),
		},
		brands,
		daily: dailyViews(published),
		readyList: (() => {
			const taken = new Set(ctx.allPosts.filter((p) => !['failed', 'cancelled'].includes(p.status)).map((p) => p.slug));
			return ctx.stories
				.filter((x) => x.status === 'rendered' && !taken.has(x.slug))
				.slice(0, 12)
				.map((x) => ({...x, brand: name[x.channel] || x.channel}));
		})(),
		top: published
			.map((p) => ({id: p.id, slug: p.slug, title: p.title, platform: p.platform, brand: name[p.channel || 'main'] || p.channel, url: p.url, views: latestMetrics(p).views || 0}))
			.sort((x, y) => y.views - x.views)
			.slice(0, 5),
		upcoming: ctx.allPosts
			.filter((p) => UPCOMING.includes(p.status))
			.sort((x, y) => x.scheduledAt - y.scheduledAt)
			.slice(0, 8)
			.map((p) => ({...p, brand: name[p.channel || 'main'] || p.channel})),
		activeJobs: ctx.jobs,
		usage: usageTotals(),
		dryRun: ctx.acc.dryRun,
		alerts,
	};
};

const brandDetail = async (id) => {
	if (!listChannels().some((c) => c.id === id)) throw bad('brand not found', 404);
	const ctx = await context();
	const c = getChannel(id);
	const ps = ctx.allPosts.filter((p) => (p.channel || 'main') === id);
	const taken = new Set(ps.filter((p) => !['failed', 'cancelled'].includes(p.status)).map((p) => p.slug));
	const published = ps.filter((p) => p.status === 'published');
	return {
		...brandSummary(c, ctx),
		hasResearch: !!getResearch(id),
		readyList: ctx.stories.filter((x) => x.channel === id && x.status === 'rendered' && !taken.has(x.slug)).slice(0, 12),
		recentVideos: ctx.stories.filter((x) => x.channel === id).slice(0, 8),
		upcomingList: ps.filter((p) => UPCOMING.includes(p.status)).sort((x, y) => x.scheduledAt - y.scheduledAt).slice(0, 10),
		postedList: published
			.sort((x, y) => (y.publishedAt || 0) - (x.publishedAt || 0))
			.slice(0, 10)
			.map((p) => {
				let verdict = null;
				try {
					verdict = diagnose(p)?.verdict || null;
				} catch {
					// no analytics yet
				}
				return {...p, metrics: latestMetrics(p), verdict};
			}),
		daily: dailyViews(published),
		topIdeas: ideas
			.all()
			.filter((i) => i.channel === id && i.status === 'inbox')
			.sort((x, y) => (y.score || 0) - (x.score || 0))
			.slice(0, 3),
		jobs: ctx.jobs.filter((j) => (j.input?.channel || 'main') === id),
		dryRun: ctx.acc.dryRun,
	};
};

const performance = () =>
	posts
		.all()
		.filter((p) => ['published', 'queued-on-platform'].includes(p.status))
		.sort((a, b) => (b.publishedAt || b.scheduledAt || 0) - (a.publishedAt || a.scheduledAt || 0))
		.map((p) => ({...p, metrics: getAnalytics(p.id).snapshots.at(-1)?.metrics || null, lastSync: getAnalytics(p.id).snapshots.at(-1)?.at || null, diagnosis: diagnose(p)}));

// ------------------------------------------------------------------ routes

const R = [];
const route = (method, pattern, handler) => R.push([method, new RegExp(`^${pattern}$`), handler]);

route('GET', '/api/health', () => ({ok: true}));
route('GET', '/api/dashboard', () => dashboard());
route('GET', '/api/brands/([a-z0-9-]+)', (_, [id]) => brandDetail(id));

// stories
route('GET', '/api/stories', () => listStories().map((s) => ({...s, job: activeJobFor(s.slug)?.id || null, posts: posts.all().filter((p) => p.slug === s.slug).map((p) => ({platform: p.platform, status: p.status}))})));
route('GET', '/api/stories/([a-z0-9-]+)', (_, [slug]) => fullStory(needSlug(slug)));
route('POST', '/api/stories/([a-z0-9-]+)/(render|revoice|stills|revise)', (body, [slug, action]) => {
	const d = storyDetail(needSlug(slug));
	if (activeJobFor(slug)) throw bad('This video already has a job running.', 409);
	if (action !== 'revise' && !d.hasCode) throw bad('This story has no animation yet. Use "Ask for changes" to have Claude animate it.');
	if (action === 'revise') {
		const feedback = String(body.feedback || '').trim();
		if (feedback.length < 3) throw bad('Write what you want changed.');
		return enqueue({type: 'revise', slug, title: d.title, input: {feedback: feedback.slice(0, 3000)}});
	}
	return enqueue({type: action, slug, title: d.title});
});
route('DELETE', '/api/stories/([a-z0-9-]+)', (_, [slug]) => {
	needSlug(slug);
	if (activeJobFor(slug)) throw bad('Cancel the running job first.', 409);
	deleteStory(slug);
	spawnSync(process.execPath, ['scripts/sync-stories.mjs'], {cwd: ROOT, windowsHide: true});
	events.emit('stories');
	return {ok: true};
});
route('POST', '/api/stories/([a-z0-9-]+)/reveal', (_, [slug]) => {
	const video = path.join(ROOT, 'out', `${slug}.mp4`);
	openExternal(fs.existsSync(video) ? video : storyDir(needSlug(slug)), true);
	return {ok: true};
});
route('PUT', '/api/stories/([a-z0-9-]+)/package', (body, [slug]) => {
	needSlug(slug);
	const pkg = {...readPackage(slug), ...body};
	writeJson(path.join(storyDir(slug), 'package.json'), pkg);
	return pkg;
});
route('PUT', '/api/stories/([a-z0-9-]+)/style', async (body, [slug]) => {
	needSlug(slug);
	const f = path.join(storyDir(slug), 'story.json');
	const s = readJson(f, {});
	if (body.voice && body.voice !== s.voice?.name && (await findVoice(String(body.voice)))) {
		const voice = {...(s.voice || {}), name: String(body.voice), engine: engineFor(body.voice)};
		if (voice.engine === 'elevenlabs') voice.model ||= loadConfig().voice.elevenlabs?.model || el.DEFAULT_MODEL;
		else delete voice.model;
		s.voice = voice;
	}
	if (body.theme && THEMES.includes(body.theme)) s.theme = body.theme;
	if (body.captionStyle && CAPTIONS.includes(body.captionStyle)) s.captionStyle = body.captionStyle;
	if (typeof body.hookText === 'string') s.hookText = body.hookText.slice(0, 60);
	if (typeof body.flash === 'boolean') s.flash = body.flash;
	fs.writeFileSync(f, JSON.stringify(s, null, 2) + '\n');
	return {ok: true, note: 'Re-render to apply.'};
});
route('POST', '/api/stories/([a-z0-9-]+)/record/([A-Za-z][A-Za-z0-9-]*)', async (_, [slug, scene], req) => {
	needSlug(slug);
	const story = readJson(path.join(storyDir(slug), 'story.json'), {});
	if (!story.scenes?.some((s) => s.id === scene)) throw bad('unknown scene', 404);
	const buf = await readRaw(req, 25e6);
	if (buf.length < 1000) throw bad('recording is empty');
	const dir = path.join(ROOT, 'public', 'stories', slug, 'recorded');
	fs.mkdirSync(dir, {recursive: true});
	for (const f of fs.readdirSync(dir).filter((f) => f.startsWith(`${scene}.`))) fs.rmSync(path.join(dir, f));
	const ext = /ogg/.test(req.headers['content-type'] || '') ? 'ogg' : /wav/.test(req.headers['content-type'] || '') ? 'wav' : 'webm';
	fs.writeFileSync(path.join(dir, `${scene}.${ext}`), buf);
	return {ok: true, url: fileUrl(path.join(dir, `${scene}.${ext}`))};
});
route('DELETE', '/api/stories/([a-z0-9-]+)/record/([A-Za-z][A-Za-z0-9-]*)', (_, [slug, scene]) => {
	const dir = path.join(ROOT, 'public', 'stories', needSlug(slug), 'recorded');
	if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((f) => f.startsWith(`${scene}.`))) fs.rmSync(path.join(dir, f));
	return {ok: true};
});
route('POST', '/api/studio', () => {
	startStudio();
	return {url: 'http://localhost:3000'};
});

// one-click generation from Home: each job takes the best idea in the inbox (new ideas only when it is empty)
route('POST', '/api/generate', (body) => {
	const channel = getChannel(body.channel || 'main');
	const count = Math.min(6, Math.max(1, Math.floor(Number(body.count) || 1)));
	const waiting = activeJobs().filter((j) => j.type === 'auto').length;
	if (waiting + count > 10) throw bad(`${waiting} videos are already being made or queued. Wait for some to finish.`);
	return Array.from({length: count}, () => enqueue({type: 'auto', title: `Next video · ${channel.name}`, input: {channel: channel.id}}));
});

// create
route('POST', '/api/videos', async (body) => {
	const idea = String(body.idea || '').trim();
	if (idea.length < 8) throw bad('Describe the idea in a sentence or two.');
	if (idea.length > 3000) throw bad('Keep the idea under 3000 characters.');
	const channel = getChannel(body.channel || 'main');
	const input = {
		idea,
		channel: channel.id,
		format: FORMATS.includes(body.format) ? body.format : 'story',
		lang: body.lang === 'hi' ? 'hi' : body.lang === 'en' ? 'en' : channel.language,
		voice: body.voice && (await findVoice(String(body.voice))) ? String(body.voice) : null,
		seconds: [30, 45, 60].includes(Number(body.seconds)) ? Number(body.seconds) : 45,
		character: String(body.character || '').replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 30) || null,
		reference: /^[A-Za-z0-9_-]{11}$/.test(body.reference || '') ? body.reference : null,
	};
	const slug = slugify(body.title || idea);
	fs.mkdirSync(storyDir(slug), {recursive: true});
	if (body.ideaId && ideas.get(body.ideaId)) ideas.update(body.ideaId, {status: 'used', slug});
	return enqueue({type: 'create', slug, title: (body.title || idea).slice(0, 70), input});
});

// channels + research
route('GET', '/api/channels', () => listChannels().map((c) => ({...c, hasResearch: !!getResearch(c.id)})));
route('PUT', '/api/channels/([a-z0-9-]+)', (body, [id]) => saveChannel({...getChannel(id), ...body, id}));
route('POST', '/api/channels', (body) => saveChannel({...body, id: body.id || slugify(body.name || 'channel')}));
route('DELETE', '/api/channels/([a-z0-9-]+)', (_, [id]) => {
	if (listChannels().length <= 1) throw bad('Keep at least one channel.');
	deleteChannel(id);
	return {ok: true};
});
route('GET', '/api/channels/([a-z0-9-]+)/research', (_, [id]) => ({markdown: getResearch(id)}));
route('POST', '/api/channels/([a-z0-9-]+)/research', (_, [id]) => enqueue({type: 'research', title: `Audience research: ${getChannel(id).name}`, input: {channel: id}}));

// ideas
route('GET', '/api/ideas', (_, __, req) => {
	const ch = new URL(req.url, 'http://x').searchParams.get('channel');
	return ideas
		.all()
		.filter((i) => !ch || i.channel === ch)
		.sort((a, b) => (a.status === b.status ? (b.score || 0) - (a.score || 0) : a.status === 'inbox' ? -1 : 1));
});
route('POST', '/api/ideas/generate', (body) => enqueue({type: 'ideas', title: `Ideas for ${getChannel(body.channel || 'main').name}`, input: {channel: body.channel || 'main', count: Math.min(30, Math.max(4, Number(body.count) || 12)), references: (body.references || []).filter((r) => /^[A-Za-z0-9_-]{11}$/.test(r))}}));
route('PUT', '/api/ideas/([a-z0-9]+)', (body, [id]) => ideas.update(id, {status: ['inbox', 'used', 'archived'].includes(body.status) ? body.status : undefined}) ?? Promise.reject(bad('idea not found', 404)));
route('DELETE', '/api/ideas/([a-z0-9]+)', (_, [id]) => (ideas.remove(id), {ok: true}));

// discover + references
route('GET', '/api/discover', () => listDiscoveries());
route('GET', '/api/discover/([a-z0-9]+)', (_, [id]) => getDiscovery(id) ?? Promise.reject(bad('not found', 404)));
route('POST', '/api/discover', (body) => {
	const q = String(body.query || '').trim();
	if (!q) throw bad('Enter hashtags or keywords.');
	return enqueue({type: 'discover', title: `Discover: ${q}`, input: {query: q.slice(0, 120), perTag: Math.min(60, Number(body.perTag) || 30)}});
});
route('GET', '/api/references', () => {
	const dir = dataFile('references');
	if (!fs.existsSync(dir)) return [];
	return fs
		.readdirSync(dir)
		.map((id) => ({...readJson(path.join(dir, id, 'meta.json'), {id}), breakdown: readJson(path.join(dir, id, 'breakdown.json')), sheet: fs.existsSync(path.join(dir, id, 'sheet.jpg')) ? fileUrl(path.join(dir, id, 'sheet.jpg')) : null}))
		.sort((a, b) => (b.at || 0) - (a.at || 0));
});
route('POST', '/api/references', (body) => {
	const url = String(body.url || '').trim();
	if (!/(youtube\.com\/shorts\/|youtu\.be\/|v=)[A-Za-z0-9_-]{11}/.test(url)) throw bad('Paste a YouTube Shorts link.');
	return enqueue({type: 'breakdown', title: 'Break down reference', input: {url}});
});

// publish
route('GET', '/api/posts', () => posts.all().sort((a, b) => (b.scheduledAt || 0) - (a.scheduledAt || 0)));
route('POST', '/api/stories/([a-z0-9-]+)/schedule', (body, [slug]) => {
	needSlug(slug);
	const when = body.when === 'now' ? 'now' : Number.isFinite(Number(body.when)) && Number(body.when) > 0 ? Number(body.when) : 'next';
	const platforms = (body.platforms || []).filter((p) => ['youtube', 'instagram'].includes(p));
	if (!platforms.length) throw bad('Pick at least one platform.');
	writeMeta(slug, {approvedAt: Date.now()});
	return schedule({slug, channel: body.channel || readMeta(slug).channel || 'main', platforms, when, meta: body.meta || {}});
});
route('POST', '/api/posts/([a-z0-9]+)/cancel', (_, [id]) => cancelPost(id));
route('POST', '/api/posts/([a-z0-9]+)/retry', (_, [id]) => retryPost(id));
route('PUT', '/api/posts/([a-z0-9]+)', (body, [id]) => reschedule(id, Number(body.scheduledAt)));
route('POST', '/api/posts/([a-z0-9]+)/fix', (_, [id]) => {
	const p = posts.get(id);
	if (!p) throw bad('post not found', 404);
	const d = diagnose(p);
	const fixes = d.findings.filter((f) => f.check !== 'winner');
	if (!fixes.length) throw bad('Nothing to fix — this post is doing fine.');
	if (activeJobFor(p.slug)) throw bad('This video already has a job running.', 409);
	const feedback = `Make a NEW VERSION to re-test (${p.platform === 'instagram' ? 'as a trial Reel' : 'as a new Short'}). Diagnosis from real analytics:\n${fixes.map((f) => `- ${f.check}: ${f.signal} → ${f.action}`).join('\n')}\nUse the next-best hook from story.json "hooks" if the hook is the problem.`;
	return enqueue({type: 'revise', slug: p.slug, title: `Fix: ${p.title}`, input: {feedback, fromPost: id}});
});
route('GET', '/api/performance', () => performance());
route('POST', '/api/performance/sync', async () => ({synced: await syncAll()}));
route('GET', '/api/posts/([a-z0-9]+)/analytics', (_, [id]) => ({...getAnalytics(id), diagnosis: posts.get(id) ? diagnose(posts.get(id)) : null}));
route('GET', '/api/account-health', (_, __, req) => accountHealth(queryBrand(req)));
route('GET', '/api/dm-log', () => dmLog().slice(-200).reverse());
route('POST', '/api/dm/poll', async () => ({sent: await pollComments()}));

// accounts
const brandOf = (id) => {
	const b = String(id || 'main');
	if (!listChannels().some((c) => c.id === b)) throw bad('brand not found', 404);
	return b;
};
const queryBrand = (req) => brandOf(new URL(req.url, 'http://x').searchParams.get('brand'));
route('GET', '/api/accounts', async () => {
	const a = await accounts();
	return {...a, brands: a.brands.map((b) => ({...b, logo: brandLogo(b.name)})), elevenlabs: await el.status()};
});
route('GET', '/api/accounts/brand', (_, __, req) => {
	const b = queryBrand(req);
	return brandAccounts(b).then((a) => ({brand: b, ...a}));
});
route('POST', '/api/accounts/youtube/client', (body) => yt.setClient(body.json ?? body));
route('GET', '/api/accounts/youtube/connect', (_, __, req) => withAccount(queryBrand(req), () => ({url: yt.authUrl({redirectUri: REDIRECT}), redirectUri: REDIRECT})));
route('POST', '/api/accounts/youtube/disconnect', (body) => withAccount(brandOf(body.brand), () => yt.disconnect()));
route('POST', '/api/accounts/instagram', (body) =>
	withAccount(brandOf(body.brand), () => ig.connectWithToken({accessToken: String(body.accessToken || '').trim(), host: body.host === 'graph.facebook.com' ? 'graph.facebook.com' : 'graph.instagram.com', igUserId: body.igUserId || undefined})),
);
route('POST', '/api/accounts/instagram/refresh', (body) => withAccount(brandOf(body.brand), () => ig.refreshIfNeeded({force: true})));
route('POST', '/api/accounts/instagram/disconnect', (body) => withAccount(brandOf(body.brand), () => ig.disconnect()));

// jobs, system, settings
route('GET', '/api/jobs', () => listJobs());
route('GET', '/api/jobs/([a-z0-9]+)', (_, [id]) => getJob(id) ?? Promise.reject(bad('job not found', 404)));
route('POST', '/api/jobs/([a-z0-9]+)/cancel', (_, [id]) => ({ok: cancel(id)}));
route('GET', '/api/system', () => ({checks: checks(), platform: process.platform}));
route('GET', '/api/voices', () => getVoices());
route('POST', '/api/voices/sample', async (body) => ({url: await voiceSample(String(body.voice || ''))}));
route('GET', '/api/usage', () => usageTotals());
route('GET', '/api/settings', () => ({config: loadConfig(), local: loadLocalConfig()}));
route('PUT', '/api/settings', async (body) => {
	const patch = {};
	const v = body.voice || {};
	const voices = await getVoices();
	const pick = (lang) => {
		const found = voices[lang].find((o) => o.id === v[lang]?.name);
		if (!found) return undefined;
		return {engine: found.engine, name: found.id, speed: Math.min(1.4, Math.max(0.7, Number(v[lang]?.speed) || 1))};
	};
	const en = pick('en');
	const hi = pick('hi');
	if (en || hi) patch.voice = {...(en && {en}), ...(hi && {hi})};
	const e = body.elevenlabs;
	if (e && typeof e === 'object') {
		const clamp = (x, d) => Math.min(1, Math.max(0, Number.isFinite(Number(x)) && x !== '' ? Number(x) : d));
		patch.voice = {
			...(patch.voice || {}),
			elevenlabs: {
				model: el.MODELS.some((m) => m.id === e.model) ? e.model : el.DEFAULT_MODEL,
				stability: clamp(e.stability, 0.45),
				similarity: clamp(e.similarity, 0.8),
				style: clamp(e.style, 0),
			},
		};
	}
	if (body.lexicon && typeof body.lexicon === 'object') patch.voice = {...(patch.voice || {}), lexicon: Object.fromEntries(Object.entries(body.lexicon).slice(0, 200).map(([k, val]) => [String(k).slice(0, 40), String(val).slice(0, 60)]))};
	if (body.whisper) patch.whisper = {bin: String(body.whisper.bin || '').slice(0, 400), model: String(body.whisper.model || '').slice(0, 400), multilingual: String(body.whisper.multilingual || '').slice(0, 400)};
	if (body.render) patch.render = {concurrency: Math.max(0, Math.min(16, Number(body.render.concurrency) || 0)), crf: Math.max(12, Math.min(30, Number(body.render.crf) || 18))};
	if (body.claude?.bin) patch.claude = {bin: String(body.claude.bin).slice(0, 400)};
	if (body.publishing) patch.publishing = {dryRun: !!body.publishing.dryRun};
	return {config: saveLocalConfig(patch), note: body.publishing ? 'Restart the app (Ctrl+C, then npm start) to apply the dry-run change.' : undefined};
});

// ------------------------------------------------------------------ server

const oauthPage = (title, msg) => `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="font:16px system-ui;padding:40px;max-width:560px;margin:auto"><h2>${title}</h2><p>${msg}</p><p><a href="/#/home">Back to the app</a></p></body>`;

const server = http.createServer(async (req, res) => {
	try {
		const u = new URL(req.url, `http://${HOST}`);
		const p = u.pathname;

		// Requests arriving through the temporary Cloudflare tunnel may only fetch the one video being posted.
		if (req.headers['cf-ray'] || req.headers['cf-connecting-ip']) {
			const m = p.match(/^\/public\/([a-f0-9]{36})\.mp4$/);
			if (p === '/api/health') return send(res, 200, {ok: true});
			const f = m && publicFileFor(m[1]);
			return f ? serveFile(req, res, f) : fail(res, 404, 'not found');
		}

		const origin = req.headers.origin;
		if (origin && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return fail(res, 403, 'forbidden origin');

		if (p === '/oauth/youtube/callback') {
			try {
				const r = await yt.handleCallback(Object.fromEntries(u.searchParams), {redirectUri: REDIRECT});
				const brand = getChannel(r.brand || 'main');
				const others = [];
				for (const c of listChannels()) if (c.id !== brand.id && (await brandAccounts(c.id)).youtube.channel?.id === r.channel?.id) others.push(c.name);
				const warn = others.length ? `<br><br><span style="color:#c0392b"><b>Note:</b> this YouTube channel is also connected to ${others.map((n) => `<b>${n.replace(/</g, '&lt;')}</b>`).join(', ')}. Each brand should have its own channel.</span>` : '';
				return send(res, 200, oauthPage('YouTube connected', `<b>${(r.channel?.title || 'Your channel').replace(/</g, '&lt;')}</b> is now connected to the brand <b>${brand.name.replace(/</g, '&lt;')}</b>. You can close this tab.${warn}`), 'text/html; charset=utf-8');
			} catch (e) {
				return send(res, 400, oauthPage('YouTube connection failed', String(e.message).replace(/</g, '&lt;')), 'text/html; charset=utf-8');
			}
		}

		if (p === '/api/events') {
			res.writeHead(200, {'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive'});
			res.write('retry: 2000\n\n');
			const on = (type) => (data) => res.write(`event: ${type}\ndata: ${JSON.stringify(data ?? {})}\n\n`);
			const handlers = [
				[events, 'job', on('job')],
				[events, 'log', on('log')],
				[events, 'stories', on('stories')],
				[pubEvents, 'change', on('posts')],
				[pubEvents, 'log', on('postlog')],
			];
			for (const [em, k, h] of handlers) em.on(k, h);
			const ping = setInterval(() => res.write(': ping\n\n'), 20000);
			req.on('close', () => {
				clearInterval(ping);
				for (const [em, k, h] of handlers) em.off(k, h);
			});
			return;
		}

		if (p.startsWith('/api/')) {
			for (const [method, re, handler] of R) {
				const m = p.match(re);
				if (!m || req.method !== method) continue;
				const isRaw = /\/record\//.test(p);
				const body = ['POST', 'PUT'].includes(req.method) && !isRaw ? await readBody(req) : {};
				const out = await handler(body, m.slice(1), req);
				if (/stories|videos/.test(p) && req.method !== 'GET') events.emit('stories');
				return send(res, 200, out ?? {ok: true});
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
		return serveFile(req, res, path.join(WEB, 'index.html'));
	} catch (e) {
		fail(res, e.code && Number.isInteger(e.code) ? e.code : 500, e.message || 'error');
	}
});

const boot = async () => {
	const missing = checks().filter((c) => c.required && !c.ok);
	if (missing.some((c) => ['python', 'kokoro', 'sounds'].includes(c.id))) {
		console.log('First run: setting things up (Python packages, voice model, sounds)…');
		const {setup} = await import('../scripts/setup.mjs');
		await setup();
	}
	for (const c of checks().filter((x) => x.required && !x.ok)) console.warn(`! ${c.label}: ${c.fix}`);
	loadJobs();
	const bgLog = (l) => console.log(`[bg] ${l}`);
	startScheduler();
	startAnalytics(bgLog);
	startAutomations(bgLog);
	server.listen(PORT, HOST, () => {
		const url = `http://${HOST}:${PORT}`;
		console.log(`\n  Animated Shorts is running at ${url}${process.env.SHORTS_DRY_RUN === '1' ? '  (DRY RUN: nothing is really posted)' : ''}\n  Press Ctrl+C to stop.\n`);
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
void tick;
