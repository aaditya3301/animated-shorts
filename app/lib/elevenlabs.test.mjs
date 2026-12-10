// Offline tests for elevenlabs.mjs. No network, no real secrets.
// Run from the repo root: node app/lib/elevenlabs.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, afterEach, describe, test} from 'node:test';

// Point the secret store at a throwaway folder BEFORE secrets.mjs is loaded.
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), 'el-test-'));
process.env.APPDATA = SANDBOX;
process.env.XDG_CONFIG_HOME = SANDBOX;
delete process.env.ELEVENLABS_API_KEY;

const el = await import('./elevenlabs.mjs');
const {engineFor} = await import('./channels.mjs');

const KEY = 'sk_test0123456789abcdef0123456789abcdef01234567';
const VOICES = {
	voices: [
		{voice_id: 'premade1', name: 'Liam - Energetic, Social Media Creator', category: 'premade', labels: {accent: 'american', gender: 'male'}, preview_url: 'https://example.test/liam.mp3'},
		{voice_id: 'hindi1', name: 'Kanika - Relatable Hindi Voice', category: 'professional', labels: {accent: 'standard', gender: 'female', language: 'hi'}},
		{voice_id: 'clone1', name: 'My Voice', category: 'cloned', labels: {}},
	],
	has_more: false,
};
const SUB = {tier: 'starter', character_count: 1700, character_limit: 40000, next_character_count_reset_unix: 1800000000, can_use_instant_voice_cloning: true};

const realFetch = globalThis.fetch;
const calls = [];
const mock = (routes) => {
	globalThis.fetch = async (url, opts = {}) => {
		calls.push({url: String(url), key: opts.headers?.['xi-api-key']});
		for (const [re, [status, body]] of routes) if (re.test(String(url))) return new Response(JSON.stringify(body), {status});
		return new Response('{}', {status: 404});
	};
};
afterEach(() => {
	globalThis.fetch = realFetch;
	calls.length = 0;
});
after(() => fs.rmSync(SANDBOX, {recursive: true, force: true}));

describe('elevenlabs', () => {
	test('not connected without a key', async () => {
		assert.equal(el.apiKey(), null);
		assert.deepEqual(await el.status(), {connected: false});
		assert.deepEqual(await el.listVoices(), []);
	});

	test('rejects malformed keys without calling the API', async () => {
		mock([]);
		await assert.rejects(el.connect('not a key'), /does not look like/);
		assert.equal(calls.length, 0);
	});

	test('connect validates the key, stores it and reports credits', async () => {
		mock([
			[/\/v2\/voices/, [200, VOICES]],
			[/\/v1\/user\/subscription/, [200, SUB]],
		]);
		const s = await el.connect(KEY);
		assert.equal(s.connected, true);
		assert.equal(s.remaining, 38300);
		assert.equal(s.videosLeft, Math.floor(38300 / el.CHARS_PER_VIDEO));
		assert.equal(el.apiKey(), KEY);
		assert.ok(calls.every((c) => c.key === KEY));
	});

	test('a bad key is not saved', async () => {
		mock([[/\/v2\/voices/, [401, {detail: {status: 'invalid_api_key', message: 'Invalid API key'}}]]]);
		await assert.rejects(el.connect('sk_wrong0123456789abcdef0123456789'), /Invalid API key/);
		assert.equal(el.apiKey(), KEY); // the earlier good key is untouched
	});

	test('voices map to picker entries: own voices first, Hindi tagged', async () => {
		mock([[/\/v2\/voices/, [200, VOICES]]]);
		const list = await el.listVoices();
		assert.deepEqual(
			list.map((v) => v.id),
			['el:hindi1', 'el:clone1', 'el:premade1'], // own voices (Kanika, My Voice) by name, then premade
		);
		const liam = list.find((v) => v.voiceId === 'premade1');
		assert.equal(liam.engine, 'elevenlabs');
		assert.equal(liam.lang, 'en');
		assert.match(liam.label, /^★ Liam — Energetic, Social Media Creator \(American male\) · ElevenLabs$/);
		assert.equal(list.find((v) => v.voiceId === 'hindi1').lang, 'hi');
		assert.equal(engineFor(liam.id), 'elevenlabs');
		assert.equal(engineFor('hi-IN-SwaraNeural'), 'edge');
		assert.equal(engineFor('af_heart:0.6+am_michael:0.4'), 'kokoro');
	});

	test('a key without "User: read" still counts as connected', async () => {
		el.disconnect();
		process.env.ELEVENLABS_API_KEY = KEY;
		mock([[/\/v1\/user\/subscription/, [401, {detail: {status: 'missing_permissions', message: 'missing user_read'}}]]]);
		const s = await el.status({fresh: true});
		assert.equal(s.connected, true);
		assert.match(s.error, /missing user_read/);
		assert.equal(s.videosLeft, null);
		delete process.env.ELEVENLABS_API_KEY;
	});

	test('disconnect forgets the key', async () => {
		el.disconnect();
		assert.equal(el.apiKey(), null);
	});
});
