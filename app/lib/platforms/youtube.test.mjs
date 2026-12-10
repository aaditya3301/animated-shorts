// Offline tests for the YouTube module. Run: node app/lib/platforms/youtube.test.mjs
// globalThis.fetch is mocked and secrets go to an in-memory store, so nothing reaches Google or the real secret store.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, afterEach, beforeEach, describe, test} from 'node:test';

delete process.env.SHORTS_DRY_RUN;
const yt = await import('./youtube.mjs');
const I = yt._internal;

const CLIENT = {client_id: '123-abc.apps.googleusercontent.com', client_secret: 'GOCSPX-test'};
const REDIRECT = 'http://127.0.0.1:5178/oauth/youtube/callback';
const SESSION = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=SESSION1';

const memoryStore = () => {
	const map = new Map();
	return {
		map,
		get: (name) => (map.has(name) ? structuredClone(map.get(name)) : null),
		set: (name, value) => {
			map.set(name, structuredClone(value));
			return value;
		},
		update: (name, patch) => {
			const value = {...(map.get(name) || {}), ...patch};
			map.set(name, value);
			return value;
		},
		delete: (name) => {
			map.delete(name);
		},
	};
};

let mem = memoryStore();
I.setStore(mem);

const realFetch = globalThis.fetch;
let calls = [];
const mockFetch = (handler) => {
	calls = [];
	globalThis.fetch = async (url, init = {}) => {
		const call = {
			url: String(url),
			method: init.method || 'GET',
			headers: Object.fromEntries(new Headers(init.headers)),
			body: init.body,
		};
		calls.push(call);
		return handler(call, calls.length);
	};
};
const noFetch = () =>
	mockFetch((call) => {
		throw new Error(`unexpected fetch ${call.method} ${call.url}`);
	});

const json = (status, body, headers = {}) =>
	new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json', ...headers}});
const empty = (status, headers = {}) => new Response(null, {status, headers});
const bodyText = (body) => (body instanceof URLSearchParams ? body.toString() : String(body));
const form = (body) => Object.fromEntries(new URLSearchParams(bodyText(body)));

beforeEach(() => {
	mem = memoryStore();
	I.setStore(mem);
});
afterEach(() => {
	globalThis.fetch = realFetch;
});

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-test-'));
after(() => fs.rmSync(tmpDir, {recursive: true, force: true}));

const tempFile = (name, size) => {
	const file = path.join(tmpDir, name);
	const data = crypto.randomBytes(size);
	fs.writeFileSync(file, data);
	return {file, data};
};

describe('setClient', () => {
	test('accepts the Desktop app JSON, the web JSON and a plain object', () => {
		assert.deepEqual(yt.setClient({installed: {...CLIENT, redirect_uris: ['http://localhost']}}), {
			clientId: CLIENT.client_id,
			type: 'installed',
		});
		assert.deepEqual(mem.get('youtube-client'), CLIENT);
		const web = yt.setClient(JSON.stringify({web: CLIENT}));
		assert.equal(web.type, 'web');
		assert.match(web.warning, /redirect URIs/);
		assert.equal(yt.setClient(CLIENT).type, 'installed');
	});

	test('rejects bad input', () => {
		assert.throws(() => yt.setClient('{nope'), /not valid JSON/);
		assert.throws(() => yt.setClient({installed: {client_id: 'abc', client_secret: 'x'}}), /client_id/);
		assert.throws(() => yt.setClient({installed: {client_id: CLIENT.client_id}}), /client_secret/);
		assert.equal(mem.get('youtube-client'), null);
	});

	test('a different client id drops the saved login', () => {
		yt.setClient(CLIENT);
		mem.set('youtube-token', {access_token: 'a', refresh_token: 'r', expiry_date: Date.now() + 3600e3});
		yt.setClient(CLIENT);
		assert.ok(mem.get('youtube-token'));
		yt.setClient({client_id: 'other.apps.googleusercontent.com', client_secret: 's2'});
		assert.equal(mem.get('youtube-token'), null);
	});
});

describe('authUrl', () => {
	test('includes PKCE S256 challenge, state, scopes and offline consent', () => {
		mem.set('youtube-client', CLIENT);
		const url = new URL(yt.authUrl({redirectUri: REDIRECT}));
		assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
		const p = url.searchParams;
		assert.equal(p.get('client_id'), CLIENT.client_id);
		assert.equal(p.get('redirect_uri'), REDIRECT);
		assert.equal(p.get('response_type'), 'code');
		assert.equal(p.get('access_type'), 'offline');
		assert.equal(p.get('prompt'), 'consent');
		assert.equal(p.get('include_granted_scopes'), 'true');
		assert.equal(p.get('code_challenge_method'), 'S256');
		assert.match(p.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/);
		assert.match(p.get('state'), /^[A-Za-z0-9_-]{32}$/);
		assert.deepEqual(p.get('scope').split(' '), [
			'https://www.googleapis.com/auth/youtube.upload',
			'https://www.googleapis.com/auth/youtube.force-ssl',
			'https://www.googleapis.com/auth/yt-analytics.readonly',
			'https://www.googleapis.com/auth/youtube.readonly',
		]);
		const again = new URL(yt.authUrl({redirectUri: REDIRECT})).searchParams;
		assert.notEqual(again.get('state'), p.get('state'));
		assert.notEqual(again.get('code_challenge'), p.get('code_challenge'));
	});

	test('needs a client and a valid redirect URI', () => {
		assert.throws(() => yt.authUrl({redirectUri: REDIRECT}), /not set up/);
		mem.set('youtube-client', CLIENT);
		assert.throws(() => yt.authUrl({redirectUri: '/oauth/youtube/callback'}), /absolute http/);
	});

	test('createPkce: challenge is base64url(sha256(verifier))', () => {
		const {verifier, challenge} = I.createPkce();
		assert.match(verifier, /^[A-Za-z0-9_-]{43}$/);
		assert.equal(challenge, crypto.createHash('sha256').update(verifier).digest('base64url'));
	});
});

describe('handleCallback, status, accessToken, disconnect', () => {
	const connect = async () => {
		mem.set('youtube-client', CLIENT);
		const p = new URL(yt.authUrl({redirectUri: REDIRECT})).searchParams;
		mockFetch((call) => {
			if (call.url === 'https://oauth2.googleapis.com/token') {
				const f = form(call.body);
				assert.equal(f.grant_type, 'authorization_code');
				assert.equal(f.code, 'CODE1');
				assert.equal(f.redirect_uri, REDIRECT);
				assert.equal(f.client_id, CLIENT.client_id);
				assert.equal(crypto.createHash('sha256').update(f.code_verifier).digest('base64url'), p.get('code_challenge'));
				return json(200, {
					access_token: 'at1',
					refresh_token: 'rt1',
					expires_in: 3599,
					scope: I.SCOPES.join(' '),
					token_type: 'Bearer',
				});
			}
			if (call.url === 'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true') {
				assert.equal(call.headers.authorization, 'Bearer at1');
				return json(200, {
					items: [{id: 'UC123', snippet: {title: 'Tiny Tales', thumbnails: {default: {url: 'https://yt3.example/a.jpg'}}}}],
				});
			}
			throw new Error(`unexpected ${call.url}`);
		});
		const result = await yt.handleCallback({code: 'CODE1', state: p.get('state')}, {redirectUri: REDIRECT});
		return {result, state: p.get('state')};
	};

	test('stores tokens and channel', async () => {
		const before = Date.now();
		const {result, state} = await connect();
		assert.deepEqual(result.channel, {id: 'UC123', title: 'Tiny Tales', thumbnail: 'https://yt3.example/a.jpg'});
		assert.deepEqual(result.missingScopes, []);
		const tok = mem.get('youtube-token');
		assert.equal(tok.access_token, 'at1');
		assert.equal(tok.refresh_token, 'rt1');
		assert.ok(tok.expiry_date >= before + 3599e3 && tok.expiry_date <= Date.now() + 3599e3);
		assert.deepEqual(tok.channel, result.channel);
		assert.equal(calls.length, 2);
		await assert.rejects(yt.handleCallback({code: 'CODE1', state}, {redirectUri: REDIRECT}), /invalid or expired/);

		const s = await yt.status();
		assert.equal(s.configured, true);
		assert.equal(s.connected, true);
		assert.deepEqual(s.channel, result.channel);
		assert.equal(s.scopes.length, 4);
		assert.equal(new Date(s.expiresAt).getTime(), tok.expiry_date);
	});

	test('reports a cancelled consent and an unknown state', async () => {
		mem.set('youtube-client', CLIENT);
		const state = new URL(yt.authUrl({redirectUri: REDIRECT})).searchParams.get('state');
		await assert.rejects(yt.handleCallback({error: 'access_denied', state}), /cancelled/);
		await assert.rejects(yt.handleCallback({code: 'x', state}), /invalid or expired/);
		await assert.rejects(yt.handleCallback({code: 'x', state: 'made-up'}), /invalid or expired/);
	});

	test('surfaces the API error message from the token exchange', async () => {
		mem.set('youtube-client', CLIENT);
		const state = new URL(yt.authUrl({redirectUri: REDIRECT})).searchParams.get('state');
		mockFetch(() => json(400, {error: 'invalid_grant', error_description: 'Malformed auth code.'}));
		await assert.rejects(yt.handleCallback({code: 'bad', state}), /invalid_grant\): Malformed auth code\./);
		assert.equal(mem.get('youtube-token'), null);
	});

	test('status never throws', async () => {
		const s = await yt.status();
		assert.equal(s.configured, false);
		assert.equal(s.connected, false);
		assert.equal(s.channel, null);
		assert.deepEqual(s.scopes, []);
		assert.equal(s.expiresAt, null);
		I.setStore({
			get: () => {
				throw new Error('DPAPI failed');
			},
		});
		const broken = await yt.status();
		assert.equal(broken.configured, false);
		assert.match(broken.error, /DPAPI failed/);
	});

	test('accessToken returns a fresh token without refreshing', async () => {
		mem.set('youtube-client', CLIENT);
		mem.set('youtube-token', {access_token: 'fresh', refresh_token: 'rt1', expiry_date: Date.now() + 30 * 60e3});
		noFetch();
		assert.equal(await I.accessToken(), 'fresh');
		assert.equal(calls.length, 0);
	});

	test('accessToken refreshes within 2 minutes of expiry, once for concurrent callers', async () => {
		mem.set('youtube-client', CLIENT);
		mem.set('youtube-token', {access_token: 'old', refresh_token: 'rt1', expiry_date: Date.now() + 60e3, scope: 'x'});
		mockFetch(async (call) => {
			assert.equal(call.url, 'https://oauth2.googleapis.com/token');
			const f = form(call.body);
			assert.equal(f.grant_type, 'refresh_token');
			assert.equal(f.refresh_token, 'rt1');
			return json(200, {access_token: 'new', expires_in: 3599});
		});
		const [a, b] = await Promise.all([I.accessToken(), I.accessToken()]);
		assert.equal(a, 'new');
		assert.equal(b, 'new');
		assert.equal(calls.length, 1);
		const tok = mem.get('youtube-token');
		assert.equal(tok.access_token, 'new');
		assert.equal(tok.refresh_token, 'rt1');
		assert.ok(tok.expiry_date > Date.now() + 3500e3);
		assert.equal(await I.accessToken(), 'new');
		assert.equal(calls.length, 1);
	});

	test('invalid_grant deletes the token and explains the 7-day Testing limit', async () => {
		mem.set('youtube-client', CLIENT);
		mem.set('youtube-token', {access_token: 'old', refresh_token: 'dead', expiry_date: Date.now() - 1});
		mockFetch(() => json(400, {error: 'invalid_grant', error_description: 'Token has been expired or revoked.'}));
		await assert.rejects(I.accessToken(), (err) => {
			assert.ok(err.message.startsWith('YouTube login expired — reconnect in Accounts'));
			assert.match(err.message, /Testing/);
			assert.match(err.message, /7 days/);
			assert.doesNotMatch(err.message, /dead/);
			return true;
		});
		assert.equal(mem.get('youtube-token'), null);
		await assert.rejects(I.accessToken(), /not connected/);
	});

	test('a 401 from the API forces one token refresh', async () => {
		const tokens = [];
		const getToken = async (opts = {}) => {
			tokens.push(opts.force ? 'forced' : 'normal');
			return opts.force ? 't2' : 't1';
		};
		mockFetch((call) => (call.headers.authorization === 'Bearer t1' ? json(401, {error: {code: 401, message: 'Invalid Credentials'}}) : json(200, {items: []})));
		await yt.fetchStats(['a1'], {getToken});
		assert.deepEqual(tokens, ['normal', 'forced']);
	});

	test('disconnect revokes best-effort and always deletes the token', async () => {
		mem.set('youtube-client', CLIENT);
		mem.set('youtube-token', {access_token: 'at', refresh_token: 'r/t+1', expiry_date: Date.now() + 3600e3});
		mockFetch(() => empty(200));
		assert.deepEqual(await yt.disconnect(), {revoked: true});
		assert.equal(calls[0].method, 'POST');
		assert.equal(calls[0].url, 'https://oauth2.googleapis.com/revoke?token=r%2Ft%2B1');
		assert.equal(mem.get('youtube-token'), null);
		assert.ok(mem.get('youtube-client'));

		mem.set('youtube-token', {access_token: 'at', refresh_token: 'rt', expiry_date: Date.now() + 3600e3});
		mockFetch(() => {
			throw new TypeError('fetch failed');
		});
		assert.deepEqual(await yt.disconnect(), {revoked: false});
		assert.equal(mem.get('youtube-token'), null);
	});
});

describe('upload metadata', () => {
	const now = Date.parse('2026-12-10T10:00:00Z');

	test('truncates, strips angle brackets and sets every status flag explicitly', () => {
		const meta = I.buildUploadMetadata(
			{
				title: `<b>Why\n cats</b> ${'x'.repeat(200)}`,
				description: `Look <here> ${'d'.repeat(6000)}`,
				tags: ['#shorts', 'Shorts', 'life hack', 'a,b', '', '<x>'],
				defaultLanguage: 'en',
				defaultAudioLanguage: 'hi',
			},
			now,
		);
		assert.equal(meta.snippet.title.length, 100);
		assert.ok(meta.snippet.title.startsWith('bWhy cats/b xxx'));
		assert.equal(meta.snippet.description.length, 5000);
		assert.ok(meta.snippet.description.startsWith('Look here '));
		assert.deepEqual(meta.snippet.tags, ['shorts', 'life hack', 'a b', 'x']);
		assert.equal(meta.snippet.categoryId, '22');
		assert.equal(meta.snippet.defaultLanguage, 'en');
		assert.equal(meta.snippet.defaultAudioLanguage, 'hi');
		assert.deepEqual(meta.status, {privacyStatus: 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: false});
	});

	test('keeps the description under 5000 UTF-8 bytes and never splits an emoji', () => {
		const hindi = I.buildUploadMetadata({title: 'x', description: 'नमस्ते '.repeat(2000)}, now).snippet.description;
		assert.ok(Buffer.byteLength(hindi) <= 5000);
		assert.ok(hindi.length > 1000);
		const title = I.buildUploadMetadata({title: `${'a'.repeat(99)}😀😀`}, now).snippet.title;
		assert.equal(title, 'a'.repeat(99));
		assert.equal(I.truncateChars('ab😀c', 3), 'ab');
		assert.equal(I.truncateBytes('aé😀', 3), 'aé');
	});

	test('publishAt forces private and must be in the future', () => {
		const meta = I.buildUploadMetadata(
			{title: 'T', privacyStatus: 'public', publishAt: '2026-12-11T12:30:00+05:30', madeForKids: true, containsSyntheticMedia: true},
			now,
		);
		assert.deepEqual(meta.status, {
			privacyStatus: 'private',
			publishAt: '2026-12-11T07:00:00.000Z',
			selfDeclaredMadeForKids: true,
			containsSyntheticMedia: true,
		});
		assert.throws(() => I.buildUploadMetadata({title: 'T', publishAt: '2026-12-10T09:00:00Z'}, now), /future/);
		assert.throws(() => I.buildUploadMetadata({title: 'T', publishAt: 'tomorrow-ish'}, now), /not a valid date/);
		assert.equal(I.buildUploadMetadata({title: 'T', publishAt: null, privacyStatus: 'unlisted'}, now).status.privacyStatus, 'unlisted');
	});

	test('validates title, privacy, category and languages', () => {
		assert.throws(() => I.buildUploadMetadata({title: ' <> '}, now), /title is required/);
		assert.throws(() => I.buildUploadMetadata({title: 'T', privacyStatus: 'friends'}, now), /privacyStatus/);
		assert.throws(() => I.buildUploadMetadata({title: 'T', categoryId: 'music'}, now), /categoryId/);
		assert.throws(() => I.buildUploadMetadata({title: 'T', defaultLanguage: 'english please'}, now), /defaultLanguage/);
	});

	test('tags stay within the 500-character budget', () => {
		const tags = I.cleanTags(Array.from({length: 100}, (_, i) => `tag number ${i}`));
		const cost = tags.reduce((sum, t, i) => sum + t.length + 2 + (i ? 1 : 0), 0);
		assert.ok(cost <= 500);
		assert.ok(tags.length > 20);
	});
});

describe('upload helpers', () => {
	test('parseRange', () => {
		assert.equal(I.parseRange('bytes=0-262143'), 262144);
		assert.equal(I.parseRange('0-9'), 10);
		assert.equal(I.parseRange(null), 0);
		assert.equal(I.parseRange(''), 0);
		assert.throws(() => I.parseRange('bytes=abc'), /Unexpected Range/);
	});

	test('chunk planner uses 8 MiB chunks and 256 KiB multiples', () => {
		const MiB = 1024 * 1024;
		assert.equal(I.CHUNK_SIZE, 8 * MiB);
		assert.deepEqual(I.planChunks(16 * MiB + 1), [
			{start: 0, end: 8 * MiB - 1, length: 8 * MiB},
			{start: 8 * MiB, end: 16 * MiB - 1, length: 8 * MiB},
			{start: 16 * MiB, end: 16 * MiB, length: 1},
		]);
		assert.deepEqual(I.planChunks(600000, 262144).map((c) => c.length), [262144, 262144, 75712]);
		assert.deepEqual(I.chunkAt(100000, 600000, 262144), {start: 100000, end: 362143, length: 262144});
		assert.throws(() => I.chunkAt(0, 10, 1000), /256 KiB/);
		assert.throws(() => I.chunkAt(10, 10, 262144), RangeError);
	});

	test('backoff grows, caps and honours Retry-After', () => {
		assert.ok(I.backoffMs(1) >= 1000 && I.backoffMs(1) < 2000);
		assert.ok(I.backoffMs(3) >= 4000 && I.backoffMs(3) < 5000);
		assert.ok(I.backoffMs(20) >= 32000 && I.backoffMs(20) < 33000);
		assert.ok(I.backoffMs(1, '10') >= 10000);
		assert.equal(I.backoffMs(1, '600'), 60000);
	});
});

describe('resumable upload', () => {
	const CHUNK = 256 * 1024;
	const SIZE = 600000;

	const run = async (sequence, {file, data, deps = {}, options = {}} = {}) => {
		const tmp = file ? {file, data} : tempFile(`v${Math.random().toString(36).slice(2)}.mp4`, SIZE);
		const sleeps = [];
		const progress = [];
		const tokens = [];
		mockFetch((call, n) => {
			const step = sequence[n - 1];
			if (!step) throw new Error(`unexpected request #${n}: ${call.method} ${call.headers['content-range']}`);
			return step(call, tmp.data);
		});
		const promise = yt.upload(
			{file: tmp.file, title: 'Two-minute rule', tags: ['habits'], onProgress: (f) => progress.push(f), ...options},
			{
				chunkSize: CHUNK,
				sleep: async (ms) => {
					sleeps.push(ms);
				},
				getToken: async (opts = {}) => {
					tokens.push(opts.force ? 'forced' : 'normal');
					return 'tok';
				},
				...deps,
			},
		);
		return {promise, sleeps, progress, tokens, tmp};
	};

	const start = (call) => {
		assert.equal(call.method, 'POST');
		assert.equal(call.url, 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status');
		assert.equal(call.headers.authorization, 'Bearer tok');
		assert.equal(call.headers['x-upload-content-length'], String(SIZE));
		assert.equal(call.headers['x-upload-content-type'], 'video/mp4');
		assert.match(call.headers['content-type'], /^application\/json/);
		const meta = JSON.parse(call.body);
		assert.equal(meta.snippet.title, 'Two-minute rule');
		assert.equal(meta.status.selfDeclaredMadeForKids, false);
		return empty(200, {location: SESSION});
	};
	const chunk = (from, to, reply) => (call, data) => {
		assert.equal(call.method, 'PUT');
		assert.equal(call.url, SESSION);
		assert.equal(call.headers['content-range'], `bytes ${from}-${to}/${SIZE}`);
		assert.ok(Buffer.isBuffer(call.body));
		assert.equal(call.body.length, to - from + 1);
		assert.ok(call.body.equals(data.subarray(from, to + 1)), 'chunk bytes match the file');
		return reply();
	};
	const statusQuery = (reply) => (call) => {
		assert.equal(call.method, 'PUT');
		assert.equal(call.headers['content-range'], `bytes */${SIZE}`);
		assert.equal(call.body, undefined);
		return reply();
	};
	const stored = (last) => () => empty(308, last === null ? {} : {range: `bytes=0-${last}`});
	const done = () => json(200, {id: 'vid123', status: {uploadStatus: 'uploaded', privacyStatus: 'public'}});

	test('survives a 308 and a 503 and resumes from the stored range', async () => {
		const {promise, sleeps, progress, tokens} = await run([
			start,
			chunk(0, 262143, stored(262143)),
			chunk(262144, 524287, () => empty(503)),
			statusQuery(stored(262143)),
			chunk(262144, 524287, stored(524287)),
			chunk(524288, 599999, done),
		]);
		const result = await promise;
		assert.equal(result.videoId, 'vid123');
		assert.equal(result.url, 'https://youtube.com/shorts/vid123');
		assert.equal(result.uploadStatus, 'uploaded');
		assert.equal(calls.length, 6);
		assert.equal(sleeps.length, 1);
		assert.ok(sleeps[0] >= 1000);
		assert.deepEqual(progress, [0, 262144 / SIZE, 524288 / SIZE, 1]);
		assert.ok(tokens.every((t) => t === 'normal'));
	});

	test('a network error triggers a status query and a partial range resumes mid-chunk', async () => {
		const {promise, sleeps} = await run([
			start,
			() => {
				throw new TypeError('fetch failed');
			},
			statusQuery(stored(99999)),
			chunk(100000, 362143, stored(362143)),
			chunk(362144, 599999, done),
		]);
		assert.equal((await promise).videoId, 'vid123');
		assert.equal(sleeps.length, 1);
	});

	test('a status query with no Range header restarts from byte 0', async () => {
		const {promise} = await run([
			start,
			chunk(0, 262143, () => empty(502)),
			statusQuery(stored(null)),
			chunk(0, 262143, stored(262143)),
			chunk(262144, 524287, stored(524287)),
			chunk(524288, 599999, done),
		]);
		assert.equal((await promise).videoId, 'vid123');
	});

	test('a 401 mid-upload refreshes the token once and resumes', async () => {
		const {promise, tokens} = await run([
			start,
			chunk(0, 262143, () => json(401, {error: {code: 401, message: 'Invalid Credentials'}})),
			statusQuery(stored(null)),
			chunk(0, 262143, stored(262143)),
			chunk(262144, 524287, stored(524287)),
			chunk(524288, 599999, done),
		]);
		assert.equal((await promise).videoId, 'vid123');
		assert.deepEqual(tokens, ['normal', 'normal', 'forced', 'normal', 'normal', 'normal']);
	});

	test('gives up after 5 consecutive transient failures', async () => {
		const unavailable = () => empty(503);
		const {promise, sleeps} = await run([
			start,
			chunk(0, 262143, unavailable),
			statusQuery(unavailable),
			statusQuery(unavailable),
			statusQuery(unavailable),
			statusQuery(unavailable),
			statusQuery(unavailable),
		]);
		await assert.rejects(promise, /failed after 5 retries \(last error: HTTP 503\)/);
		assert.equal(sleeps.length, 5);
	});

	test('an expired session and a quota error fail with clear messages', async () => {
		const expired = await run([start, chunk(0, 262143, () => empty(404))]);
		await assert.rejects(expired.promise, /session expired/);

		const quota = await run([
			() =>
				json(403, {
					error: {code: 403, message: 'The request cannot be completed because you have exceeded your quota.', errors: [{reason: 'quotaExceeded'}]},
				}),
		]);
		await assert.rejects(quota.promise, (err) => {
			assert.match(err.message, /HTTP 403, quotaExceeded\): The request cannot be completed/);
			assert.match(err.message, /100 per day/);
			return true;
		});
	});

	test('validates before any network call', async () => {
		noFetch();
		await assert.rejects(yt.upload({file: path.join(tmpDir, 'missing.mp4'), title: 'T'}, {getToken: async () => 'tok'}), /Cannot read the video file/);
		const {file} = tempFile('ok.mp4', 1000);
		await assert.rejects(yt.upload({file, title: 'T', publishAt: '2020-01-01T00:00:00Z'}, {getToken: async () => 'tok'}), /future/);
		await assert.rejects(yt.upload({file, title: 'T'}, {getToken: async () => 'tok', chunkSize: 1000}), /256 KiB/);
		assert.equal(calls.length, 0);
	});
});

describe('comments, thumbnails, stats', () => {
	const getToken = async () => 'tok';

	test('postComment sends a top-level comment', async () => {
		mockFetch((call) => {
			assert.equal(call.method, 'POST');
			assert.equal(call.url, 'https://www.googleapis.com/youtube/v3/commentThreads?part=snippet');
			assert.deepEqual(JSON.parse(call.body), {snippet: {videoId: 'vid123', topLevelComment: {snippet: {textOriginal: 'First!'}}}});
			return json(200, {id: 'thread1', snippet: {topLevelComment: {id: 'comment1'}}});
		});
		assert.deepEqual(await yt.postComment('vid123', '  First!  ', {getToken}), {commentId: 'comment1', threadId: 'thread1'});
		await assert.rejects(yt.postComment('vid123', '   ', {getToken}), /empty/);
	});

	test('postComment explains disabled comments and does not retry a POST', async () => {
		mockFetch(() => json(403, {error: {code: 403, message: 'Comments are disabled.', errors: [{reason: 'commentsDisabled'}]}}));
		await assert.rejects(yt.postComment('vid123', 'hi', {getToken}), /Comments are disabled\. — Comments are turned off/);
		mockFetch(() => empty(503));
		await assert.rejects(yt.postComment('vid123', 'hi', {getToken}), /HTTP 503/);
		assert.equal(calls.length, 1);
	});

	test('setThumbnail posts the image bytes', async () => {
		const {file, data} = tempFile('thumb.jpg', 5000);
		mockFetch((call) => {
			assert.equal(call.method, 'POST');
			assert.equal(call.url, 'https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=vid123&uploadType=media');
			assert.equal(call.headers['content-type'], 'image/jpeg');
			assert.ok(call.body.equals(data));
			return json(200, {items: [{default: {url: 'https://i.ytimg.com/d.jpg'}, high: {url: 'https://i.ytimg.com/h.jpg'}}]});
		});
		assert.deepEqual(await yt.setThumbnail('vid123', file, {getToken}), {url: 'https://i.ytimg.com/h.jpg'});
		const big = tempFile('big.jpg', 2 * 1024 * 1024 + 1);
		await assert.rejects(yt.setThumbnail('vid123', big.file, {getToken}), /at most 2 MB/);
	});

	test('fetchStats batches 50 ids per call and maps fields', async () => {
		const ids = Array.from({length: 120}, (_, i) => `v${i}`);
		mockFetch((call) => {
			const url = new URL(call.url);
			assert.equal(url.pathname, '/youtube/v3/videos');
			assert.equal(url.searchParams.get('part'), 'statistics,status');
			const batch = url.searchParams.get('id').split(',');
			return json(200, {
				items: batch
					.filter((id) => id !== 'v7')
					.map((id) => ({
						id,
						statistics: {viewCount: '1200', likeCount: '34', commentCount: '5'},
						status: {privacyStatus: 'private', publishAt: '2026-12-12T07:00:00Z', uploadStatus: 'processed'},
					})),
			});
		});
		const stats = await yt.fetchStats([...ids, 'v0', ''], {getToken});
		assert.deepEqual(
			calls.map((c) => new URL(c.url).searchParams.get('id').split(',').length),
			[50, 50, 20],
		);
		assert.equal(Object.keys(stats).length, 120);
		assert.deepEqual(stats.v0, {
			views: 1200,
			likes: 34,
			comments: 5,
			privacyStatus: 'private',
			publishAt: '2026-12-12T07:00:00Z',
			uploadStatus: 'processed',
		});
		assert.equal(stats.v7.missing, true);
		assert.deepEqual(await yt.fetchStats([], {getToken}), {});
	});

	test('mapVideoStats handles hidden counts and rejections', () => {
		assert.deepEqual(I.mapVideoStats({statistics: {viewCount: '10'}, status: {uploadStatus: 'rejected', rejectionReason: 'copyright'}}), {
			views: 10,
			likes: 0,
			comments: 0,
			privacyStatus: null,
			publishAt: null,
			uploadStatus: 'rejected',
			rejectionReason: 'copyright',
		});
	});
});

describe('analytics', () => {
	const getToken = async () => 'tok';

	test('mapReportRows maps by column name', () => {
		const rows = I.mapReportRows({
			columnHeaders: [{name: 'likes'}, {name: 'views'}],
			rows: [
				[3, 100],
				[4, 200],
			],
		});
		assert.deepEqual(rows, [
			{likes: 3, views: 100},
			{likes: 4, views: 200},
		]);
		assert.deepEqual(I.mapReportRows({columnHeaders: [{name: 'views'}]}), []);
	});

	test('retries without engagedViews and maps base and retention rows by header name', async () => {
		mockFetch((call) => {
			const url = new URL(call.url);
			assert.equal(url.origin + url.pathname, 'https://youtubeanalytics.googleapis.com/v2/reports');
			const p = url.searchParams;
			assert.equal(p.get('ids'), 'channel==MINE');
			assert.equal(p.get('filters'), 'video==vid123');
			assert.equal(p.get('startDate'), '2026-11-01');
			assert.equal(p.get('endDate'), '2026-12-09');
			const metrics = p.get('metrics').split(',');
			if (p.get('dimensions') === 'elapsedVideoTimeRatio') {
				assert.deepEqual(metrics, ['audienceWatchRatio', 'relativeRetentionPerformance']);
				return json(200, {
					columnHeaders: [{name: 'relativeRetentionPerformance'}, {name: 'elapsedVideoTimeRatio'}, {name: 'audienceWatchRatio'}],
					rows: [
						[0.4, 0.02, 0.9],
						[0.6, 0.01, 1.1],
					],
				});
			}
			if (metrics.includes('engagedViews')) {
				return json(400, {
					error: {code: 400, message: 'Unknown identifier (engagedViews) given in field parameters.metrics.', errors: [{reason: 'badRequest'}]},
				});
			}
			const headers = [...metrics].reverse();
			const values = {
				views: 1000,
				estimatedMinutesWatched: 300,
				averageViewDuration: 18,
				averageViewPercentage: 72.5,
				likes: 40,
				shares: 6,
				comments: 3,
				subscribersGained: 2,
			};
			return json(200, {columnHeaders: headers.map((name) => ({name})), rows: [headers.map((h) => values[h])]});
		});
		const a = await yt.fetchAnalytics('vid123', {startDate: '2026-11-01', endDate: '2026-12-09'}, {getToken});
		assert.equal(calls.length, 3);
		assert.deepEqual(a, {
			views: 1000,
			engagedViews: null,
			estimatedMinutesWatched: 300,
			averageViewDuration: 18,
			averageViewPercentage: 72.5,
			likes: 40,
			shares: 6,
			comments: 3,
			subscribersGained: 2,
			retention: [
				{t: 0.01, watchRatio: 1.1, relativePerformance: 0.6},
				{t: 0.02, watchRatio: 0.9, relativePerformance: 0.4},
			],
			startDate: '2026-11-01',
			endDate: '2026-12-09',
		});
	});

	test('returns zeros and empty retention while data is still lagging', async () => {
		mockFetch((call) => {
			const names = new URL(call.url).searchParams.get('metrics').split(',');
			return json(200, {columnHeaders: names.map((name) => ({name})), rows: []});
		});
		const a = await yt.fetchAnalytics('vid123', {startDate: '2026-12-09', endDate: '2026-12-10'}, {getToken});
		assert.equal(a.views, 0);
		assert.equal(a.engagedViews, 0);
		assert.equal(a.subscribersGained, 0);
		assert.deepEqual(a.retention, []);
		assert.equal(a.retentionError, undefined);
	});

	test('a retention failure does not sink the base report; other errors do', async () => {
		mockFetch((call) => {
			const p = new URL(call.url).searchParams;
			if (p.get('dimensions')) return json(403, {error: {code: 403, message: 'Forbidden', errors: [{reason: 'forbidden'}]}});
			const names = p.get('metrics').split(',');
			return json(200, {columnHeaders: names.map((name) => ({name})), rows: [names.map(() => 1)]});
		});
		const a = await yt.fetchAnalytics('vid123', {startDate: '2026-12-01', endDate: '2026-12-09'}, {getToken});
		assert.equal(a.views, 1);
		assert.deepEqual(a.retention, []);
		assert.match(a.retentionError, /HTTP 403/);

		mockFetch(() => json(403, {error: {code: 403, message: 'Forbidden', errors: [{reason: 'forbidden'}]}}));
		await assert.rejects(yt.fetchAnalytics('vid123', {}, {getToken}), /YouTube Analytics failed \(HTTP 403, forbidden\): Forbidden/);
	});

	test('validates dates', async () => {
		noFetch();
		await assert.rejects(yt.fetchAnalytics('vid123', {startDate: '1/12/2026'}, {getToken}), /YYYY-MM-DD/);
		await assert.rejects(yt.fetchAnalytics('vid123', {startDate: '2026-12-09', endDate: '2026-12-01'}, {getToken}), /after endDate/);
	});

	test('rejectedMetric only drops optional metrics', () => {
		assert.equal(I.rejectedMetric('Unknown identifier (engagedViews) given', ['views', 'engagedViews']), 'engagedViews');
		assert.equal(I.rejectedMetric('Unknown identifier (views) given', ['views']), null);
		assert.equal(I.rejectedMetric('Invalid date range', ['views', 'engagedViews']), null);
	});
});

describe('dry run', () => {
	test('writes never touch the network and reads are deterministic', async () => {
		process.env.SHORTS_DRY_RUN = '1';
		const dry = await import('./youtube.mjs?dry-run');
		delete process.env.SHORTS_DRY_RUN;
		assert.equal(dry.DRY_RUN, true);
		assert.equal(yt.DRY_RUN, false);

		noFetch();
		const logs = [];
		const realLog = console.log;
		console.log = (...args) => logs.push(args.join(' '));
		try {
			const {file} = tempFile('dry.mp4', 4096);
			const thumb = tempFile('dry.jpg', 100);
			const progress = [];
			const up = await dry.upload({file, title: 'Dry <run>', publishAt: new Date(Date.now() + 86400e3).toISOString(), onProgress: (f) => progress.push(f)});
			assert.match(up.videoId, /^dry_/);
			assert.equal(up.url, `https://youtube.com/shorts/${up.videoId}`);
			assert.equal(up.privacyStatus, 'private');
			assert.deepEqual(progress, [1]);
			assert.match((await dry.postComment(up.videoId, 'hello')).commentId, /^dry_/);
			assert.deepEqual(await dry.setThumbnail(up.videoId, thumb.file), {url: null, dryRun: true});
			assert.equal(calls.length, 0);
			assert.equal(logs.length, 3);
			assert.match(logs[0], /\[youtube dry-run\] upload/);
			assert.match(logs[0], /"title":"Dry run"/);
			assert.doesNotMatch(logs.join('\n'), /Bearer|access_token|refresh_token|client_secret/);
		} finally {
			console.log = realLog;
		}

		const s1 = await dry.fetchStats(['abc', 'xyz']);
		const s2 = await dry.fetchStats(['abc']);
		assert.deepEqual(s1.abc, s2.abc);
		assert.notDeepEqual(s1.abc, s1.xyz);
		assert.ok(s1.abc.views > 0);
		const a1 = await dry.fetchAnalytics('abc', {startDate: '2026-12-01', endDate: '2026-12-09'});
		const a2 = await dry.fetchAnalytics('abc', {startDate: '2026-12-01', endDate: '2026-12-09'});
		assert.deepEqual(a1, a2);
		assert.equal(a1.views, s1.abc.views);
		assert.equal(a1.retention.length, 100);
		assert.equal(calls.length, 0);
	});
});
