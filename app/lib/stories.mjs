// Reads and manages the stories on disk (src/stories/<slug>) and their outputs.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from '../../scripts/config.mjs';
import {DATA} from './store.mjs';

export const STORIES_DIR = process.env.SHORTS_STORIES_DIR || path.join(ROOT, 'src', 'stories'); // the env override is for tests
const META_DIR = path.join(DATA, 'stories'); // follows SHORTS_DATA_DIR in tests
const OUT = path.join(ROOT, 'out');

const readJson = (f, fallback = null) => {
	try {
		return JSON.parse(fs.readFileSync(f, 'utf8'));
	} catch {
		return fallback;
	}
};
const stat = (f) => {
	try {
		return fs.statSync(f);
	} catch {
		return null;
	}
};
const url = (abs) => '/files/' + path.relative(ROOT, abs).split(path.sep).map(encodeURIComponent).join('/');

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const isSlug = (s) => typeof s === 'string' && SLUG_RE.test(s) && s.length <= 60;

export const slugify = (text) => {
	const stop = new Set(['a', 'an', 'the', 'of', 'to', 'and', 'or', 'for', 'in', 'on', 'with', 'about', 'how', 'why', 'what', 'is', 'my', 'your', 'make', 'video']);
	const words = String(text)
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9\s-]/g, ' ')
		.split(/\s+/)
		.filter((w) => w && !stop.has(w))
		.slice(0, 4);
	let base = words.join('-').slice(0, 40).replace(/-+$/, '') || 'short';
	let slug = base;
	for (let i = 2; fs.existsSync(path.join(STORIES_DIR, slug)); i++) slug = `${base}-${i}`;
	return slug;
};

export const readMeta = (slug) => readJson(path.join(META_DIR, `${slug}.json`), {});
export const writeMeta = (slug, patch) => {
	fs.mkdirSync(META_DIR, {recursive: true});
	const next = {...readMeta(slug), ...patch};
	fs.writeFileSync(path.join(META_DIR, `${slug}.json`), JSON.stringify(next, null, 2));
	return next;
};
export const addUsage = (slug, entry) => {
	const m = readMeta(slug);
	writeMeta(slug, {usage: [...(m.usage || []), entry]});
};

export const summarize = (slug) => {
	const dir = path.join(STORIES_DIR, slug);
	const story = readJson(path.join(dir, 'story.json'));
	const timeline = readJson(path.join(dir, 'timeline.json'));
	const hasCode = fs.existsSync(path.join(dir, 'Story.tsx'));
	const video = stat(path.join(OUT, `${slug}.mp4`));
	const poster = stat(path.join(OUT, 'posters', `${slug}.jpg`));
	const meta = readMeta(slug);
	const dirStat = stat(dir);
	const codeStat = stat(path.join(dir, 'Story.tsx'));
	const storyStat = stat(path.join(dir, 'story.json'));
	const newest = Math.max(codeStat?.mtimeMs || 0, storyStat?.mtimeMs || 0);
	const usage = (meta.usage || []).reduce(
		(a, u) => ({
			input: a.input + (u.input || 0),
			output: a.output + (u.output || 0),
			cacheRead: a.cacheRead + (u.cacheRead || 0),
			cacheWrite: a.cacheWrite + (u.cacheWrite || 0),
			costUsd: a.costUsd + (u.costUsd || 0),
		}),
		{input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0},
	);
	const status = video ? (newest > video.mtimeMs ? 'outdated' : 'rendered') : hasCode && timeline ? 'ready' : story ? 'draft' : 'empty';
	return {
		slug,
		channel: meta.channel || meta.input?.channel || 'main', // the brand this video belongs to
		title: story?.title || slug,
		format: story?.format || null,
		lang: story?.lang || null,
		voice: story?.voice || null,
		scenes: story?.scenes?.length || 0,
		duration: timeline?.duration || null,
		hasScript: !!story,
		hasVoice: !!timeline,
		hasCode,
		status,
		video: video ? {url: url(path.join(OUT, `${slug}.mp4`)) + `?v=${Math.round(video.mtimeMs)}`, size: video.size, renderedAt: video.mtimeMs} : null,
		poster: poster ? url(path.join(OUT, 'posters', `${slug}.jpg`)) + `?v=${Math.round(poster.mtimeMs)}` : null,
		idea: meta.idea || null,
		createdAt: meta.createdAt || dirStat?.birthtimeMs || dirStat?.mtimeMs || 0,
		usage,
	};
};

export const listStories = () => {
	if (!fs.existsSync(STORIES_DIR)) return [];
	return fs
		.readdirSync(STORIES_DIR, {withFileTypes: true})
		.filter((d) => d.isDirectory() && isSlug(d.name))
		.map((d) => summarize(d.name))
		.sort((a, b) => b.createdAt - a.createdAt);
};

export const storyDetail = (slug) => {
	const dir = path.join(STORIES_DIR, slug);
	if (!fs.existsSync(dir)) return null;
	const story = readJson(path.join(dir, 'story.json'));
	const sheet = stat(path.join(OUT, 'stills', slug, 'sheet.png'));
	return {
		...summarize(slug),
		script: story?.scenes?.map((s) => ({id: s.id, say: s.say, visual: s.visual})) || [],
		stills: sheet ? url(path.join(OUT, 'stills', slug, 'sheet.png')) + `?v=${Math.round(sheet.mtimeMs)}` : null,
		usageLog: readMeta(slug).usage || [],
	};
};

export const deleteStory = (slug) => {
	const targets = [
		path.join(STORIES_DIR, slug),
		path.join(ROOT, 'public', 'stories', slug),
		path.join(OUT, `${slug}.mp4`),
		path.join(OUT, `${slug}.raw.mp4`),
		path.join(OUT, 'posters', `${slug}.jpg`),
		path.join(OUT, 'stills', slug),
		path.join(META_DIR, `${slug}.json`),
	];
	for (const t of targets) fs.rmSync(t, {recursive: true, force: true});
};
