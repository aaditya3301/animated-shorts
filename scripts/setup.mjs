// One-time setup: Python virtualenv + packages, voice models, sound effects.
//   npm run setup
// Safe to re-run; it skips whatever is already in place.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {ROOT, loadConfig, pythonBin} from './config.mjs';
import {MODEL_FILES, checks, findSystemPython} from './system.mjs';

const step = (s) => console.log(`\n▶ ${s}`);
const run = (cmd, args) => {
	const r = spawnSync(cmd, args, {stdio: 'inherit', cwd: ROOT, env: {...process.env, PYTHONIOENCODING: 'utf-8'}});
	if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed`);
};

const download = async (url, dest) => {
	const file = path.join(ROOT, dest);
	if (fs.existsSync(file)) return console.log(`  ✓ ${dest}`);
	fs.mkdirSync(path.dirname(file), {recursive: true});
	const res = await fetch(url);
	if (!res.ok || !res.body) throw new Error(`download failed ${res.status}: ${url}`);
	const total = Number(res.headers.get('content-length')) || 0;
	let got = 0;
	let last = 0;
	const body = Readable.fromWeb(res.body);
	body.on('data', (c) => {
		got += c.length;
		if (total && Date.now() - last > 500) {
			last = Date.now();
			process.stdout.write(`\r  ${dest}  ${((got / total) * 100).toFixed(0)}% of ${(total / 1e6).toFixed(0)} MB   `);
		}
	});
	await pipeline(body, fs.createWriteStream(file + '.part'));
	fs.renameSync(file + '.part', file);
	process.stdout.write(`\r  ✓ ${dest} (${(got / 1e6).toFixed(0)} MB)            \n`);
};

export const setup = async () => {
	step('Python virtualenv');
	if (!fs.existsSync(pythonBin())) {
		const py = findSystemPython();
		if (!py) throw new Error('Python 3.10+ not found. Install it from python.org and re-run `npm run setup`.');
		console.log(`  using ${py.cmd} ${py.pre.join(' ')} (${py.version})`);
		run(py.cmd, [...py.pre, '-m', 'venv', '.venv']);
	}
	run(pythonBin(), ['-m', 'pip', 'install', '--disable-pip-version-check', '-q', '-r', 'requirements.txt']);
	console.log('  ✓ packages installed');

	step('Voice model (Kokoro, ~350 MB)');
	for (const m of MODEL_FILES.kokoro) await download(m.url, m.file);

	step('Caption timing model (whisper.cpp, optional)');
	const cfg = loadConfig();
	if (cfg.whisper?.model === MODEL_FILES.whisperBaseEn.file) {
		await download(MODEL_FILES.whisperBaseEn.url, MODEL_FILES.whisperBaseEn.file);
	} else {
		console.log(`  using ${cfg.whisper?.model}`);
	}

	step('Sound effects + music');
	if (!fs.existsSync(path.join(ROOT, 'public/sfx/pop.wav'))) run(pythonBin(), ['scripts/sounds.py']);
	else console.log('  ✓ public/sfx');

	step('Stories');
	run(process.execPath, ['scripts/sync-stories.mjs']);

	step('Checks');
	let missing = 0;
	for (const c of checks()) {
		console.log(`  ${c.ok ? '✓' : c.required ? '✗' : '○'} ${c.label.padEnd(46)} ${c.ok ? c.detail : `→ ${c.fix}`}`);
		if (!c.ok && c.required) missing++;
	}
	console.log(missing ? `\n${missing} required item(s) missing, see above.` : '\nReady. Start the app with: npm start');
	return missing === 0;
};

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/').replace(/^([A-Za-z]:)/, '/$1')}`) {
	setup().catch((e) => {
		console.error(`\n✗ ${e.message}`);
		process.exit(1);
	});
}
