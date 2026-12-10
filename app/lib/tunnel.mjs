// Temporary public HTTPS URL for the local app server, via a Cloudflare quick tunnel
// (https://<random>.trycloudflare.com). Instagram Login publishing needs a public video_url,
// so the app opens a tunnel for the duration of one upload and closes it afterwards.
//
// No account is needed for quick tunnels. The cloudflared binary is taken from PATH, then from
// <repo>/tools, and is otherwise downloaded once from the official GitHub release.
import {spawn, spawnSync} from 'node:child_process';
import dns from 'node:dns';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TOOLS_DIR = path.join(ROOT, 'tools');
const RELEASE = 'https://github.com/cloudflare/cloudflared/releases/latest/download';
const EXE = process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared';

const log = (...a) => console.log('[tunnel]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ pure helpers

/** Finds the quick-tunnel URL in cloudflared output. Ignores api.trycloudflare.com (error lines). */
export function parseTunnelUrl(text) {
	const m = String(text || '').match(/https:\/\/(?!api\.)[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com\b/i);
	return m ? m[0].toLowerCase() : null;
}

/** True once cloudflared reports an edge connection (the URL is only routable after this). */
export const isRegistered = (text) => /Registered tunnel connection|Connection [0-9a-f-]+ registered/i.test(String(text || ''));

/** Release asset names to try, in order, for this OS/CPU. */
export function assetsFor(platform = process.platform, arch = process.arch) {
	if (platform === 'win32') return [arch === 'ia32' ? 'cloudflared-windows-386.exe' : 'cloudflared-windows-amd64.exe'];
	if (platform === 'darwin') return arch === 'arm64' ? ['cloudflared-darwin-arm64.tgz', 'cloudflared-darwin-amd64.tgz'] : ['cloudflared-darwin-amd64.tgz'];
	if (platform === 'linux') {
		if (arch === 'x64') return ['cloudflared-linux-amd64'];
		if (arch === 'arm64') return ['cloudflared-linux-arm64'];
		if (arch === 'arm') return ['cloudflared-linux-arm'];
		if (arch === 'ia32') return ['cloudflared-linux-386'];
	}
	throw new Error(`No cloudflared build for ${platform}/${arch}. Install cloudflared yourself and put it on PATH.`);
}

const whichSync = (exe) => {
	for (const dir of (process.env.PATH || '').split(path.delimiter)) {
		if (!dir) continue;
		const p = path.join(dir.replace(/^"|"$/g, ''), exe);
		try {
			if (fs.statSync(p).isFile()) return p;
		} catch {
			/* not here */
		}
	}
	return null;
};

const runsOk = (bin) => {
	const r = spawnSync(bin, ['--version'], {encoding: 'utf8', windowsHide: true, timeout: 15000});
	return r.status === 0 ? (r.stdout || r.stderr || '').trim().split('\n')[0] : null;
};

// ------------------------------------------------------------------ binary

let ensuring = null;

/** Absolute path to a working cloudflared binary; downloads it into tools/ when missing. */
export function ensureCloudflared() {
	ensuring ??= findOrDownload().finally(() => {
		ensuring = null;
	});
	return ensuring;
}

async function findOrDownload() {
	const onPath = whichSync(EXE);
	if (onPath) return onPath;
	const local = path.join(TOOLS_DIR, EXE);
	if (fs.existsSync(local) && fs.statSync(local).size > 0) return local;

	fs.mkdirSync(TOOLS_DIR, {recursive: true});
	let lastErr;
	for (const asset of assetsFor()) {
		try {
			await downloadAsset(asset, local);
			const version = runsOk(local);
			if (!version) {
				fs.rmSync(local, {force: true});
				throw new Error('the downloaded cloudflared binary does not run on this machine');
			}
			log(`ready: ${version}`);
			return local;
		} catch (e) {
			lastErr = e;
		}
	}
	throw new Error(`Could not get cloudflared: ${lastErr.message}. Download it from https://github.com/cloudflare/cloudflared/releases and save it as ${local}.`);
}

async function downloadAsset(asset, dest) {
	const url = `${RELEASE}/${asset}`;
	log(`downloading ${asset} from the official cloudflared GitHub release…`);
	const res = await fetch(url, {redirect: 'follow', signal: AbortSignal.timeout(5 * 60 * 1000)});
	if (!res.ok) throw new Error(`download failed: HTTP ${res.status} for ${asset}`);
	const buf = Buffer.from(await res.arrayBuffer());
	if (buf.length < 1024 * 1024) throw new Error(`download of ${asset} looks truncated (${buf.length} bytes)`);
	log(`downloaded ${asset} (${(buf.length / 1048576).toFixed(1)} MB)`);

	const tmp = `${dest}.${process.pid}.part`;
	try {
		if (asset.endsWith('.tgz')) {
			const tgz = `${tmp}.tgz`;
			fs.writeFileSync(tgz, buf);
			const r = spawnSync('tar', ['-xzf', tgz, '-C', path.dirname(dest)], {encoding: 'utf8'});
			fs.rmSync(tgz, {force: true});
			if (r.status !== 0) throw new Error(`could not extract ${asset}: ${(r.stderr || r.error?.message || '').trim()}`);
			if (!fs.existsSync(dest)) throw new Error(`${asset} did not contain a cloudflared binary`);
		} else {
			fs.writeFileSync(tmp, buf);
			fs.renameSync(tmp, dest);
		}
		if (process.platform !== 'win32') fs.chmodSync(dest, 0o755);
	} finally {
		fs.rmSync(tmp, {force: true});
	}
}

// ------------------------------------------------------------------ process management

const live = new Set();

const killTree = (child) => {
	if (!child || child.exitCode !== null || child.signalCode !== null) return;
	try {
		if (process.platform === 'win32') {
			spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {stdio: 'ignore', windowsHide: true});
		} else {
			child.kill('SIGTERM');
			setTimeout(() => child.exitCode === null && child.kill('SIGKILL'), 3000).unref();
		}
	} catch {
		/* already gone */
	}
};

// cloudflared is a separate process; make sure it never outlives the app.
process.once('exit', () => {
	for (const c of live) killTree(c);
});

/** For tests: the set of cloudflared processes still running. */
export const _internal = {live};

// ------------------------------------------------------------------ reachability check

// Resolve through public resolvers first: a lookup made before the tunnel's DNS record exists
// can leave a negative entry in the OS cache (up to 15 min on Windows) and make the check fail.
const resolver = new dns.Resolver({timeout: 3000, tries: 1});
resolver.setServers(['1.1.1.1', '8.8.8.8']);
const publicLookup = (hostname, options, cb) => {
	if (typeof options === 'function') [cb, options] = [options, {}];
	resolver.resolve4(hostname, (err, addrs) => {
		if (err || !addrs?.length) return dns.lookup(hostname, options, cb);
		if (options?.all) return cb(null, addrs.map((address) => ({address, family: 4})));
		cb(null, addrs[0], 4);
	});
};

/** GETs url once; resolves {ok, status} or {ok:false, error}. Never rejects. */
export function checkUrl(url, timeoutMs = 8000) {
	return new Promise((resolve) => {
		const req = https.get(url, {lookup: publicLookup, timeout: timeoutMs, headers: {'user-agent': 'animated-shorts-tunnel-check'}}, (res) => {
			res.resume();
			resolve({ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode});
		});
		req.on('timeout', () => req.destroy(new Error('timed out')));
		req.on('error', (e) => resolve({ok: false, error: e.code || e.message}));
	});
}

// ------------------------------------------------------------------ tunnel

/**
 * Opens a quick tunnel to http://127.0.0.1:<localPort> and waits until <url>/api/health answers 200.
 * Returns {url, pid, close()}. On any failure the cloudflared process is killed before rejecting.
 * Options (mainly for tests): bin, args, check(url) → {ok}, timeoutMs, verifyMs, healthPath.
 */
export async function openTunnel(localPort, opts = {}) {
	const port = Number(localPort);
	if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`openTunnel: invalid port ${localPort}`);
	const {timeoutMs = 90000, verifyMs = 60000, healthPath = '/api/health', check = checkUrl} = opts;
	const bin = opts.bin || (await ensureCloudflared());
	const args = opts.args || ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`];

	const started = Date.now();
	const deadline = started + timeoutMs;
	const child = spawn(bin, args, {stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true});
	live.add(child);

	let output = '';
	let url = null;
	let registered = false;
	let exited = null;
	let wake = () => {};
	const onData = (chunk) => {
		output = (output + chunk.toString()).slice(-8000);
		url ??= parseTunnelUrl(output);
		registered ||= isRegistered(output);
		wake();
	};
	child.stdout.on('data', onData);
	child.stderr.on('data', onData);
	child.on('error', (e) => {
		exited = `could not start cloudflared (${e.code || e.message})`;
		wake();
	});
	child.on('exit', (code, signal) => {
		live.delete(child);
		exited ??= `cloudflared exited (${signal || `code ${code}`})`;
		wake();
	});

	// Sleeps until new output/exit or ms elapse, whichever comes first.
	const waitEvent = (ms) =>
		new Promise((r) => {
			const t = setTimeout(r, Math.max(0, ms));
			wake = () => {
				clearTimeout(t);
				r();
			};
		});
	const tail = () =>
		output
			.split('\n')
			.map((l) => l.trim())
			.filter(Boolean)
			.slice(-4)
			.join(' | ');

	let closed = null;
	const close = () => {
		closed ??= new Promise((resolve) => {
			if (child.exitCode !== null || child.signalCode !== null || exited) {
				live.delete(child);
				return resolve();
			}
			const t = setTimeout(resolve, 5000);
			t.unref();
			child.once('exit', () => {
				clearTimeout(t);
				resolve();
			});
			killTree(child);
		});
		return closed;
	};

	try {
		// 1. Wait for the URL in cloudflared's log.
		while (!url) {
			if (exited) throw new Error(`${exited} before a URL was assigned. ${tail()}`);
			if (Date.now() >= deadline) throw new Error(`cloudflared gave no tunnel URL within ${Math.round(timeoutMs / 1000)} s. ${tail()}`);
			await waitEvent(deadline - Date.now());
		}
		log(`assigned ${url}; waiting for it to become reachable…`);

		// 2. Give the edge connection a moment to register (the URL is printed slightly earlier).
		const regDeadline = Math.min(deadline, Date.now() + 20000);
		while (!registered && !exited && Date.now() < regDeadline) await waitEvent(regDeadline - Date.now());
		if (exited) throw new Error(`${exited} while connecting. ${tail()}`);

		// 3. Verify from the outside: GET <url>/api/health must answer 200 (DNS can lag a few seconds).
		const verifyDeadline = Math.min(deadline, Date.now() + verifyMs);
		let last = 'no response yet';
		for (;;) {
			const r = await check(`${url}${healthPath}`);
			if (r?.ok) break;
			last = r?.error || (r?.status ? `HTTP ${r.status}` : last);
			if (exited) throw new Error(`${exited} while verifying the tunnel. ${tail()}`);
			if (Date.now() + 2000 >= verifyDeadline) {
				throw new Error(`The tunnel ${url} did not become reachable in time (last check: ${last}). Check your internet connection or firewall and try again.`);
			}
			await sleep(2000);
		}
		log(`reachable after ${((Date.now() - started) / 1000).toFixed(1)} s`);
		return {url, pid: child.pid, close};
	} catch (e) {
		await close();
		throw e;
	}
}
