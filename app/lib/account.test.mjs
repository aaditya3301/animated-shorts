// Offline tests: each brand has its own YouTube and Instagram login.
// Run from the repo root: node app/lib/account.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, describe, test} from 'node:test';

const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), 'account-test-'));
process.env.APPDATA = SANDBOX;
process.env.XDG_CONFIG_HOME = SANDBOX;
delete process.env.SHORTS_DRY_RUN;

const {currentAccount, scopedKey, withAccount} = await import('./account.mjs');
const yt = await import('./platforms/youtube.mjs');
after(() => fs.rmSync(SANDBOX, {recursive: true, force: true}));

describe('per-brand accounts', () => {
	test('the main brand keeps the original secret names', () => {
		assert.equal(currentAccount(), 'main');
		assert.equal(scopedKey('youtube-token'), 'youtube-token');
		assert.equal(withAccount('paisa-explained', () => scopedKey('instagram-token')), 'instagram-token.paisa-explained');
	});

	test('the brand survives awaits and nests', async () => {
		const seen = await withAccount('b1', async () => {
			await new Promise((r) => setTimeout(r, 5));
			const inner = await withAccount('b2', async () => currentAccount());
			return [currentAccount(), inner];
		});
		assert.deepEqual(seen, ['b1', 'b2']);
		assert.equal(currentAccount(), 'main');
	});

	test('YouTube status reads each brand\'s own login', async () => {
		const data = new Map([
			['youtube-client', {client_id: 'id', client_secret: 'secret'}],
			['youtube-token', {refresh_token: 'r1', channel: {title: 'One More Hack'}}],
			['youtube-token.b2', {refresh_token: 'r2', channel: {title: 'Second Brand'}}],
		]);
		const previous = yt._internal.setStore({get: (k) => data.get(k) ?? null, set: (k, v) => data.set(k, v), update: (k, v) => data.set(k, {...data.get(k), ...v}), delete: (k) => data.delete(k)});
		try {
			assert.equal((await yt.status()).channel.title, 'One More Hack');
			assert.equal((await withAccount('b2', () => yt.status())).channel.title, 'Second Brand');
			const third = await withAccount('b3', () => yt.status());
			assert.equal(third.configured, true, 'the OAuth client is shared');
			assert.equal(third.connected, false, 'a new brand starts unconnected');
			const realFetch = globalThis.fetch;
			const revoked = [];
			globalThis.fetch = async (url) => (revoked.push(String(url)), new Response('', {status: 200}));
			try {
				await withAccount('b2', () => yt.disconnect());
			} finally {
				globalThis.fetch = realFetch;
			}
			assert.ok(revoked[0].includes('token=r2'), 'only the b2 login is revoked');
			assert.equal(data.has('youtube-token.b2'), false);
			assert.equal(data.has('youtube-token'), true, 'disconnecting one brand leaves the others');
		} finally {
			yt._internal.setStore(previous);
		}
	});
});
