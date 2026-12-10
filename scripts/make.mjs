// Story -> finished Short.
//   npm run make -- <slug> [--revoice] [--skip-voice]
// 1. voice   story.json -> narration.wav + timeline.json   (scripts/voice.py)
// 2. sync    register the story as a Remotion composition
// 3. render  Remotion -> out/<slug>.raw.mp4
// 4. master  ffmpeg loudness to -14 LUFS -> out/<slug>.mp4, poster -> out/posters/<slug>.jpg
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ROOT, loadConfig, pythonBin} from './config.mjs';

const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith('--'));
if (!slug) {
	console.error('usage: npm run make -- <slug> [--revoice] [--skip-voice]');
	process.exit(1);
}
const cfg = loadConfig();
const has = (f) => args.includes(f);
const run = (cmd, a) => execFileSync(cmd, a, {stdio: 'inherit', cwd: ROOT});
const t0 = Date.now();
const out = path.join(ROOT, 'out');

if (!has('--skip-voice')) {
	console.log('\n== voice');
	run(pythonBin(), ['scripts/voice.py', slug, ...(has('--revoice') ? ['--force'] : [])]);
}
console.log('\n== sync');
run(process.execPath, ['scripts/sync-stories.mjs']);

console.log('\n== render');
fs.mkdirSync(path.join(out, 'posters'), {recursive: true});
const raw = path.join(out, `${slug}.raw.mp4`);
const conc = cfg.render?.concurrency || Math.max(2, Math.min(6, os.cpus().length - 2));
run(process.execPath, [
	path.join(ROOT, 'node_modules/@remotion/cli/remotion-cli.js'),
	'render',
	'src/index.ts',
	slug,
	raw,
	`--concurrency=${conc}`,
	`--crf=${cfg.render?.crf ?? 18}`,
]);

console.log('\n== master (loudness -14 LUFS)');
const final = path.join(out, `${slug}.mp4`);
run('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11,alimiter=limit=0.8:level=disabled', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', final]);
fs.rmSync(raw);
run('ffmpeg', ['-v', 'error', '-y', '-ss', '2.5', '-i', final, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', path.join(out, 'posters', `${slug}.jpg`)]);
console.log('\n== qa');
try {
	const {qaVideo} = await import('./qa.mjs');
	for (const c of qaVideo(slug).checks) console.log(`${c.level === 'ok' ? '✓' : c.level === 'error' ? '✗' : '!'} ${c.id.padEnd(10)} ${c.msg}`);
} catch (e) {
	console.log(`qa skipped: ${e.message}`);
}
console.log(`\ndone in ${((Date.now() - t0) / 1000).toFixed(0)}s -> ${final}`);
