// Preview frames without rendering the whole video.
//   npm run stills -- <slug> [seconds...]
// Default: one frame near the end of every scene. Writes the single frames and a
// contact sheet (out/stills/<slug>/sheet.png) that is cheap for Claude to read.
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition} from '@remotion/renderer';
import {ROOT} from './config.mjs';

const [slug, ...secs] = process.argv.slice(2);
if (!slug) {
	console.error('usage: npm run stills -- <slug> [seconds...]');
	process.exit(1);
}
execFileSync(process.execPath, [path.join(ROOT, 'scripts/sync-stories.mjs')], {stdio: 'inherit', cwd: ROOT});
const timeline = JSON.parse(fs.readFileSync(path.join(ROOT, `src/stories/${slug}/timeline.json`), 'utf8'));
const times = secs.length ? secs.map(Number) : timeline.scenes.map((s) => +(s.start + (s.end - s.start) * 0.85).toFixed(2));

const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src/index.ts')});
const composition = await selectComposition({serveUrl, id: slug});
const outDir = path.join(ROOT, 'out', 'stills', slug);
fs.rmSync(outDir, {recursive: true, force: true});
fs.mkdirSync(outDir, {recursive: true});
const files = [];
for (const t of times) {
	const frame = Math.min(composition.durationInFrames - 1, Math.round(t * composition.fps));
	const output = path.join(outDir, `${String(frame).padStart(5, '0')}.png`);
	await renderStill({serveUrl, composition, frame, output, scale: 0.5});
	files.push(output);
	console.log(`still ${t}s -> ${path.relative(ROOT, output)}`);
}

// contact sheet: up to 5 columns of 270x480 tiles
const cols = Math.min(5, files.length);
const rows = Math.ceil(files.length / cols);
const tiles = files.map((_, i) => `[${i}:v]scale=270:480,drawtext=text='${i + 1}':x=10:y=10:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6[t${i}]`);
const pads = [];
for (let i = files.length; i < rows * cols; i++) pads.push(`color=c=white:s=270x480:d=1[t${i}]`);
const layout = Array.from({length: rows * cols}, (_, i) => `${(i % cols) * 270}_${Math.floor(i / cols) * 480}`).join('|');
const inputs = Array.from({length: rows * cols}, (_, i) => `[t${i}]`).join('');
const filter = [...tiles, ...pads, `${inputs}xstack=inputs=${rows * cols}:layout=${layout}[out]`].join(';');
const sheet = path.join(outDir, 'sheet.png');
if (files.length === 1) fs.copyFileSync(files[0], sheet);
else execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap((f) => ['-i', f]), '-filter_complex', filter, '-map', '[out]', '-frames:v', '1', sheet]);
console.log(`sheet -> ${path.relative(ROOT, sheet)}`);
