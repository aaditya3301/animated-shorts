// Secret store for platform tokens. Never inside the repo.
//   Windows: %APPDATA%\animated-shorts\secrets\<name>.bin, encrypted with DPAPI (current user).
//   macOS/Linux: ~/.config/animated-shorts/secrets/<name>.json with mode 0600.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const BASE =
	process.platform === 'win32'
		? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'animated-shorts', 'secrets')
		: path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'animated-shorts', 'secrets');

const NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const cache = new Map();

const fileFor = (name) => {
	if (!NAME_RE.test(name)) throw new Error(`invalid secret name: ${name}`);
	return path.join(BASE, process.platform === 'win32' ? `${name}.bin` : `${name}.json`);
};

const ps = (script, input) => {
	const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
		input,
		encoding: 'utf8',
		windowsHide: true,
		maxBuffer: 16 * 1024 * 1024,
	});
	if (r.status !== 0) throw new Error(`DPAPI failed: ${(r.stderr || '').trim().slice(0, 300)}`);
	return r.stdout.trim();
};

const PROTECT =
	'Add-Type -AssemblyName System.Security; $in=[Console]::In.ReadToEnd(); $b=[Text.Encoding]::UTF8.GetBytes($in); ' +
	'$e=[Security.Cryptography.ProtectedData]::Protect($b,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Convert]::ToBase64String($e)';
const UNPROTECT =
	'Add-Type -AssemblyName System.Security; $in=[Console]::In.ReadToEnd().Trim(); $e=[Convert]::FromBase64String($in); ' +
	'$b=[Security.Cryptography.ProtectedData]::Unprotect($e,$null,[Security.Cryptography.DataProtectionScope]::CurrentUser); [Text.Encoding]::UTF8.GetString($b)';

/** Returns the stored object, or null if absent. */
export const getSecret = (name) => {
	if (cache.has(name)) return cache.get(name);
	const f = fileFor(name);
	if (!fs.existsSync(f)) return null;
	const raw = fs.readFileSync(f, 'utf8');
	const json = process.platform === 'win32' ? ps(UNPROTECT, raw) : raw;
	const value = JSON.parse(json);
	cache.set(name, value);
	return value;
};

/** Stores a JSON-serialisable object. */
export const setSecret = (name, value) => {
	const f = fileFor(name);
	fs.mkdirSync(BASE, {recursive: true});
	const json = JSON.stringify(value);
	const data = process.platform === 'win32' ? ps(PROTECT, json) : json;
	fs.writeFileSync(f, data, {mode: 0o600});
	cache.set(name, value);
	return value;
};

/** Merges a patch into an existing secret object. */
export const updateSecret = (name, patch) => setSecret(name, {...(getSecret(name) || {}), ...patch});

export const deleteSecret = (name) => {
	cache.delete(name);
	fs.rmSync(fileFor(name), {force: true});
};

export const SECRETS_DIR = BASE;
