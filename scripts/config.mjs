// Loads shorts.config.json, then shorts.config.local.json on top of it.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = path.join(ROOT, 'shorts.config.json');
const LOCAL = path.join(ROOT, 'shorts.config.local.json');

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export const merge = (a, b) => {
	const out = {...a};
	for (const [k, v] of Object.entries(b ?? {})) out[k] = isObj(v) && isObj(a?.[k]) ? merge(a[k], v) : v;
	return out;
};
const read = (f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {});

export const loadConfig = () => merge(read(BASE), read(LOCAL));
export const loadLocalConfig = () => read(LOCAL);
export const saveLocalConfig = (patch) => {
	const next = merge(read(LOCAL), patch);
	fs.writeFileSync(LOCAL, JSON.stringify(next, null, 2) + '\n');
	return loadConfig();
};
export const pythonBin = () =>
	path.join(ROOT, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
