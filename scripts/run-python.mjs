// Runs a Python script with the project's virtualenv, on any OS.
//   node scripts/run-python.mjs scripts/voice.py <args>
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {ROOT, pythonBin} from './config.mjs';

const py = pythonBin();
if (!fs.existsSync(py)) {
	console.error('Python virtualenv missing. Run: npm run setup');
	process.exit(1);
}
const r = spawnSync(py, process.argv.slice(2), {stdio: 'inherit', cwd: ROOT, env: {...process.env, PYTHONIOENCODING: 'utf-8'}});
process.exit(r.status ?? 1);
