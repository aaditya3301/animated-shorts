// Quality checks on a rendered video.
//   npm run qa -- <slug>
// Writes out/qa/<slug>/qa.json, a 1 fps contact sheet and the first frame (= Shorts thumbnail).
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT} from './config.mjs';

const run = (args) => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], {encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024});
const probe = (file) => {
	const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height,r_frame_rate', '-of', 'json', file], {encoding: 'utf8', windowsHide: true});
	return JSON.parse(r.stdout || '{}');
};

export const qaVideo = (slug) => {
	const file = path.join(ROOT, 'out', `${slug}.mp4`);
	if (!fs.existsSync(file)) throw new Error(`no render at out/${slug}.mp4`);
	const dir = path.join(ROOT, 'out', 'qa', slug);
	fs.mkdirSync(dir, {recursive: true});
	const checks = [];
	const add = (id, ok, msg, level = ok ? 'ok' : 'warn') => checks.push({id, ok, level, msg});

	const info = probe(file);
	const v = info.streams?.find((s) => s.codec_type === 'video');
	const a = info.streams?.find((s) => s.codec_type === 'audio');
	const dur = Number(info.format?.duration || 0);
	add('format', v?.width === 1080 && v?.height === 1920, `${v?.width}×${v?.height}, ${v?.r_frame_rate} fps`, v?.width === 1080 && v?.height === 1920 ? 'ok' : 'error');
	add('audio', !!a, a ? 'audio track present' : 'no audio track', a ? 'ok' : 'error');
	add('duration', dur >= 15 && dur <= 70, `${dur.toFixed(1)} s (Shorts/Reels sweet spot 30–50 s)`, dur >= 15 && dur <= 180 ? (dur >= 25 && dur <= 60 ? 'ok' : 'warn') : 'error');

	// loudness
	const lo = run(['-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']).stderr;
	const I = Number((lo.match(/I:\s+(-?[\d.]+) LUFS/g) || []).pop()?.match(/-?[\d.]+/)?.[0]);
	const TP = Number((lo.match(/Peak:\s+(-?[\d.]+) dBFS/g) || []).pop()?.match(/-?[\d.]+/)?.[0]);
	add('loudness', Math.abs(I + 14) <= 1.5, `integrated ${I} LUFS (target −14)`);
	add('true-peak', TP <= -1, `true peak ${TP} dBFS (≤ −1)`);

	// frozen picture > 1 s (every hold should creep)
	const fz = run(['-i', file, '-vf', 'freezedetect=n=0.002:d=1.0', '-map', '0:v', '-f', 'null', '-']).stderr;
	const freezes = [...fz.matchAll(/freeze_start: ([\d.]+)[\s\S]*?freeze_duration: ([\d.]+)/g)].map((m) => ({start: +(+m[1]).toFixed(2), dur: +(+m[2]).toFixed(2)}));
	add('motion', freezes.length === 0, freezes.length ? `static picture at ${freezes.map((f) => `${f.start}s (${f.dur}s)`).join(', ')}` : 'something moves in every second');

	// black frames
	const bk = run(['-i', file, '-vf', 'blackdetect=d=0.2:pix_th=0.08', '-an', '-f', 'null', '-']).stderr;
	const blacks = [...bk.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g)].map((m) => +(+m[1]).toFixed(2));
	add('black', blacks.length === 0, blacks.length ? `black frames at ${blacks.join(', ')}s` : 'no black frames');

	// thumbnail (first frame) + contact sheet
	const first = path.join(dir, 'first.jpg');
	run(['-y', '-i', file, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '3', first]);
	const cols = 6;
	const rows = Math.max(1, Math.ceil(Math.ceil(dur) / cols));
	const sheet = path.join(dir, 'sheet.jpg');
	run(['-y', '-i', file, '-vf', `fps=1,scale=180:320,tile=${cols}x${rows}`, '-frames:v', '1', '-q:v', '4', sheet]);

	const result = {slug, at: Date.now(), duration: dur, loudness: {I, TP}, freezes, blacks, checks, first: path.relative(ROOT, first), sheet: path.relative(ROOT, sheet)};
	fs.writeFileSync(path.join(dir, 'qa.json'), JSON.stringify(result, null, 2));
	return result;
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const slug = process.argv[2];
	if (!slug) {
		console.error('usage: npm run qa -- <slug>');
		process.exit(2);
	}
	const r = qaVideo(slug);
	for (const c of r.checks) console.log(`${c.level === 'ok' ? '✓' : c.level === 'error' ? '✗' : '!'} ${c.id.padEnd(10)} ${c.msg}`);
	console.log(`sheet: ${r.sheet}`);
	process.exit(r.checks.some((c) => c.level === 'error') ? 1 : 0);
}
