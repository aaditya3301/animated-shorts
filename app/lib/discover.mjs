// Outlier discovery for YouTube Shorts using yt-dlp (no API key needed).
// 1. collect Shorts ids from hashtag pages (youtube.com/hashtag/<tag>/shorts)
// 2. enrich each with views / likes / subscribers / upload date
// 3. score: views per subscriber (and views/day); with a connected YouTube account the
//    channel's own median is used instead (true "×N vs normal").
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {loadConfig} from '../../scripts/config.mjs';
import {dataFile, newId, readJson, writeJson} from './store.mjs';

const ytdlp = () => loadConfig().tools?.ytdlp || 'yt-dlp';

const runJson = (args, {onLine, timeoutMs = 600000} = {}) =>
	new Promise((resolve, reject) => {
		const p = spawn(ytdlp(), ['--no-warnings', ...args], {windowsHide: true});
		let out = '';
		let err = '';
		const timer = setTimeout(() => p.kill(), timeoutMs);
		p.stdout.on('data', (d) => {
			out += d.toString('utf8');
			let i;
			while (onLine && (i = out.indexOf('\n')) >= 0) {
				const line = out.slice(0, i);
				out = out.slice(i + 1);
				if (line.trim()) onLine(line);
			}
		});
		p.stderr.on('data', (d) => (err += d.toString('utf8')));
		p.on('error', (e) => reject(new Error(`yt-dlp not found (${e.message}). Install it and put it on PATH.`)));
		p.on('close', (code) => {
			clearTimeout(timer);
			if (code !== 0 && !onLine) return reject(new Error(err.trim().split('\n').pop() || `yt-dlp exited ${code}`));
			resolve(onLine ? null : out);
		});
	});

const tagsFrom = (query) =>
	String(query)
		.split(/[,\s]+/)
		.map((t) => t.replace(/^#/, '').toLowerCase().replace(/[^a-z0-9ऀ-ॿ]/g, ''))
		.filter(Boolean)
		.slice(0, 4);

const daysSince = (yyyymmdd) => {
	if (!yyyymmdd) return null;
	const d = Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8));
	return Math.max(1, (Date.now() - d) / 86400000);
};

/** Runs a discovery search. `log(line)` gets progress. Returns the saved result. */
export const discover = async ({query, perTag = 30, maxAgeDays = 120, log = () => {}}) => {
	const tags = tagsFrom(query);
	if (!tags.length) throw new Error('Give one or more hashtags or keywords, e.g. "studytips productivity".');
	const ids = new Set();
	for (const t of tags) {
		log(`Collecting Shorts from #${t}…`);
		try {
			const raw = await runJson(['--flat-playlist', '-J', '--playlist-end', String(perTag), `https://www.youtube.com/hashtag/${encodeURIComponent(t)}/shorts`], {timeoutMs: 120000});
			for (const e of JSON.parse(raw).entries || []) if (e.id) ids.add(e.id);
		} catch (e) {
			log(`  #${t}: ${e.message}`);
		}
	}
	log(`Found ${ids.size} Shorts. Reading their stats (this takes a minute or two)…`);
	const list = [...ids];
	const items = [];
	const workers = 4;
	const chunks = Array.from({length: workers}, (_, w) => list.filter((_, i) => i % workers === w));
	await Promise.all(
		chunks.map((chunk) =>
			chunk.length
				? runJson(['-j', '--skip-download', '--ignore-errors', ...chunk.map((id) => `https://www.youtube.com/shorts/${id}`)], {
						timeoutMs: 900000,
						onLine: (line) => {
							try {
								const v = JSON.parse(line);
								if (!v.duration || v.duration > 180) return;
								const age = daysSince(v.upload_date);
								if (maxAgeDays && age && age > maxAgeDays) return;
								const subs = v.channel_follower_count || 0;
								items.push({
									id: v.id,
									url: `https://www.youtube.com/shorts/${v.id}`,
									title: v.title,
									channel: v.channel || v.uploader,
									channelId: v.channel_id,
									subs,
									views: v.view_count || 0,
									likes: v.like_count || 0,
									comments: v.comment_count || 0,
									duration: v.duration,
									uploadDate: v.upload_date,
									ageDays: age ? Math.round(age) : null,
									thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
									viewsPerSub: +(((v.view_count || 0) / Math.max(subs, 500))).toFixed(2),
									viewsPerDay: age ? Math.round((v.view_count || 0) / age) : null,
									language: v.language || null,
								});
								if (items.length % 10 === 0) log(`  ${items.length} read…`);
							} catch {
								/* skip */
							}
						},
					})
				: null,
		),
	);
	items.sort((a, b) => b.viewsPerSub - a.viewsPerSub);
	for (const it of items) it.outlier = it.viewsPerSub >= 3 && it.views >= 20000;
	const result = {id: newId(), query, tags, at: Date.now(), basis: 'views-per-subscriber', items};
	writeJson(dataFile('discover', `${result.id}.json`), result);
	log(`Done: ${items.length} Shorts, ${items.filter((i) => i.outlier).length} outliers (≥ 3× views per subscriber).`);
	return result;
};

export const listDiscoveries = () => {
	const dir = dataFile('discover');
	if (!fs.existsSync(dir)) return [];
	return fs
		.readdirSync(dir)
		.filter((f) => f.endsWith('.json'))
		.map((f) => readJson(path.join(dir, f)))
		.filter(Boolean)
		.map(({items, ...rest}) => ({...rest, count: items.length, outliers: items.filter((i) => i.outlier).length}))
		.sort((a, b) => b.at - a.at);
};

export const getDiscovery = (id) => (/^[a-z0-9]+$/.test(id) ? readJson(dataFile('discover', `${id}.json`)) : null);

/** Downloads a reference Short (low quality is fine for analysis) and returns local paths. */
export const fetchReference = async ({url, log = () => {}}) => {
	const m = String(url).match(/(?:shorts\/|v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
	if (!m) throw new Error('Paste a YouTube Shorts link.');
	const id = m[1];
	const dir = dataFile('references', id);
	log(`Downloading reference ${id}…`);
	await runJson(['-f', 'b[height<=720][ext=mp4]/b[ext=mp4]/b', '--write-info-json', '-o', path.join(dir, 'video.%(ext)s'), `https://www.youtube.com/shorts/${id}`], {timeoutMs: 300000});
	const info = readJson(path.join(dir, 'video.info.json'), {});
	return {id, dir, video: path.join(dir, `video.${info.ext || 'mp4'}`), info};
};
