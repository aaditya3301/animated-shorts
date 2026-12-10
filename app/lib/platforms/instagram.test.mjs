// Offline tests for instagram.mjs and the pure parts of tunnel.mjs. No network, no real secrets.
// Run from the repo root: node app/lib/platforms/instagram.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, afterEach, describe, test} from 'node:test';

// Point the secret store at a throwaway folder BEFORE secrets.mjs is loaded (it reads these at import).
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), 'ig-test-'));
process.env.APPDATA = SANDBOX;
process.env.XDG_CONFIG_HOME = SANDBOX;
delete process.env.SHORTS_DRY_RUN;

const ig = await import('./instagram.mjs');
const tunnel = await import('../tunnel.mjs');
const {_internal, API_VERSION} = ig;
_internal.settings.retryBaseMs = 1;
_internal.settings.retryMaxMs = 5;

const TOKEN = 'IGAAtesttoken0123456789abcdefghijklmnopqrstuvwxyzABCDEFGH';
const IG_ID = '17841400000000001';
const AUTH = {token: TOKEN, host: 'graph.instagram.com', igUserId: IG_ID};
const FB_AUTH = {token: 'EAAtesttoken0123456789abcdefghijklmnopqrstuvwxyzABCDEFGH', host: 'graph.facebook.com', igUserId: IG_ID};
const VIDEO = path.join(SANDBOX, 'reel.mp4');
fs.writeFileSync(VIDEO, Buffer.alloc(4096, 7));
const okProbe = () => ({duration: 12.5, width: 1080, height: 1920, codec: 'h264'});

// ------------------------------------------------------------------ fetch mock

const realFetch = globalThis.fetch;
let calls = [];
/** handler(call) → {status?, body?, headers?} | Error. call = {url, method, path, headers, body, form, json}. */
function mockFetch(handler) {
	calls = [];
	globalThis.fetch = async (input, init = {}) => {
		const url = new URL(String(input));
		const body = init.body;
		const c = {url, method: init.method || 'GET', path: url.pathname, headers: init.headers || {}, body};
		if (body instanceof URLSearchParams) c.form = Object.fromEntries(body);
		if (typeof body === 'string') c.json = JSON.parse(body);
		calls.push(c);
		const out = await handler(c, calls.length);
		if (out instanceof Error) throw out;
		const {status = 200, body: resBody = {}, headers = {}} = out;
		return new Response(typeof resBody === 'string' ? resBody : JSON.stringify(resBody), {status, headers});
	};
}
const forbidFetch = () => {
	calls = [];
	globalThis.fetch = async () => {
		throw new Error('the network must not be used in this test');
	};
};
const v = (p) => `/${API_VERSION}/${p}`;
const metaError = (status, error) => ({status, body: {error: {type: 'OAuthException', fbtrace_id: 'trace', ...error}}});

afterEach(() => {
	globalThis.fetch = realFetch;
});
after(() => fs.rmSync(SANDBOX, {recursive: true, force: true}));

// ------------------------------------------------------------------ transport

describe('graph()', () => {
	test('sends the token as a Bearer header, never in the URL', async () => {
		mockFetch(() => ({body: {id: '1'}}));
		await _internal.graph('GET', 'me', {token: TOKEN, params: {fields: 'username'}});
		assert.equal(calls[0].headers.authorization, `Bearer ${TOKEN}`);
		assert.equal(calls[0].url.host, 'graph.instagram.com');
		assert.equal(calls[0].path, v('me'));
		assert.ok(!calls[0].url.search.includes(TOKEN));
	});

	test('formats Meta errors with error_user_msg and codes, redacts the token, does not retry 400', async () => {
		mockFetch(() => metaError(400, {message: `Invalid parameter (token ${TOKEN})`, code: 100, error_subcode: 2207026, error_user_msg: 'The video format is not supported.'}));
		const err = await _internal.graph('POST', `${IG_ID}/media`, {token: TOKEN, params: {a: 1}}).catch((e) => e);
		assert.match(err.message, /^Instagram API: Invalid parameter/);
		assert.match(err.message, /The video format is not supported\./);
		assert.match(err.message, /\(code 100\/2207026\)/);
		assert.match(err.message, /H\.264/);
		assert.ok(!err.message.includes(TOKEN), 'token leaked into the error message');
		assert.equal(err.code, 100);
		assert.equal(err.subcode, 2207026);
		assert.equal(calls.length, 1);
	});

	test('retries 5xx and rate-limit codes, then succeeds', async () => {
		const replies = [{status: 502, body: '<html>Bad gateway</html>'}, metaError(400, {message: 'Application request limit reached', code: 4}), {body: {id: 'ok'}}];
		mockFetch((_, n) => replies[n - 1]);
		const r = await _internal.graph('GET', 'me', {token: TOKEN});
		assert.deepEqual(r, {id: 'ok'});
		assert.equal(calls.length, 3);
	});

	test('gives up after 3 retries on network errors with a clean message', async () => {
		mockFetch(() => new TypeError('fetch failed'));
		const err = await _internal.graph('GET', 'me', {token: TOKEN}).catch((e) => e);
		assert.equal(calls.length, 4);
		assert.match(err.message, /could not reach graph\.instagram\.com/);
		assert.ok(!err.message.includes(TOKEN));
	});

	test('rejects unknown hosts so the token is never sent elsewhere', async () => {
		forbidFetch();
		await assert.rejects(_internal.graph('GET', 'me', {token: TOKEN, host: 'evil.example.com'}), /Unsupported Instagram API host/);
	});

	test('backoff is exponential and capped', () => {
		const o = {base: 1000, max: 30000, rand: () => 0};
		assert.equal(ig.backoff(0, o), 1000);
		assert.equal(ig.backoff(2, o), 4000);
		assert.equal(ig.backoff(10, o), 30000);
		assert.equal(ig.backoff(0, {...o, rand: () => 1}), 1250);
	});
});

// ------------------------------------------------------------------ container params

describe('buildContainerParams()', () => {
	test('video_url path with trial_params JSON, is_ai_generated and thumb offset', () => {
		const p = ig.buildContainerParams({videoUrl: 'https://x.trycloudflare.com/v.mp4', caption: 'Hi #one #two', trial: 'MANUAL', isAiGenerated: true, thumbOffsetMs: 1234.4});
		assert.equal(p.media_type, 'REELS');
		assert.equal(p.video_url, 'https://x.trycloudflare.com/v.mp4');
		assert.equal(p.caption, 'Hi #one #two');
		assert.equal(p.share_to_feed, 'true');
		assert.equal(p.is_ai_generated, 'true');
		assert.equal(p.thumb_offset, '1234');
		assert.deepEqual(JSON.parse(p.trial_params), {graduation_strategy: 'MANUAL'});
		assert.equal(p.upload_type, undefined);
	});

	test('resumable path, no AI flag or trial when not asked', () => {
		const p = ig.buildContainerParams({uploadType: 'resumable', shareToFeed: false, trial: 'SS_PERFORMANCE'});
		assert.equal(p.upload_type, 'resumable');
		assert.equal(p.video_url, undefined);
		assert.equal(p.share_to_feed, 'false');
		assert.equal(p.is_ai_generated, undefined);
		assert.equal(JSON.parse(p.trial_params).graduation_strategy, 'SS_PERFORMANCE');
		assert.equal(ig.buildContainerParams({uploadType: 'resumable'}).trial_params, undefined);
	});

	test('rejects bad trial values, long captions and too many hashtags', () => {
		assert.throws(() => ig.buildContainerParams({uploadType: 'resumable', trial: 'AUTO'}), /trial must be/);
		assert.throws(() => ig.buildContainerParams({uploadType: 'resumable', caption: 'x'.repeat(2201)}), /2201 characters/);
		const tags = Array.from({length: 31}, (_, i) => `#t${i}`).join(' ');
		assert.throws(() => ig.buildContainerParams({uploadType: 'resumable', caption: tags}), /31 hashtags/);
		assert.doesNotThrow(() => ig.buildContainerParams({uploadType: 'resumable', caption: tags.replace(' #t30', '')}));
	});

	test('video limits', () => {
		assert.throws(() => ig.checkVideoMeta({duration: 2}, 10), /at least 3 s/);
		assert.throws(() => ig.checkVideoMeta({duration: 901}, 10), /at most 15 min/);
		assert.throws(() => ig.checkVideoMeta({duration: 10, width: 2160}, 10), /2160 px wide/);
		assert.throws(() => ig.checkVideoMeta(null, 301 * 1048576), /300 MB/);
		assert.throws(() => ig.checkVideoMeta({duration: 5}, 10, {thumbOffsetMs: 6000}), /past the end/);
		assert.doesNotThrow(() => ig.checkVideoMeta({duration: 30, width: 1080}, 10));
		assert.doesNotThrow(() => ig.checkVideoMeta(null, 10));
	});
});

// ------------------------------------------------------------------ publishing

describe('publishReel()', () => {
	test('Instagram Login: public URL → container → polls IN_PROGRESS until FINISHED → publish → permalink', async () => {
		let polls = 0;
		mockFetch((c) => {
			if (c.method === 'POST' && c.path === v(`${IG_ID}/media`)) return {body: {id: 'C1'}};
			if (c.method === 'GET' && c.path === v('C1')) return {body: {status_code: ++polls < 3 ? 'IN_PROGRESS' : 'FINISHED', id: 'C1'}};
			if (c.method === 'POST' && c.path === v(`${IG_ID}/media_publish`)) return {body: {id: 'M1'}};
			if (c.method === 'GET' && c.path === v('M1')) return {body: {permalink: 'https://www.instagram.com/reel/ABC/', shortcode: 'ABC', timestamp: '2026-12-10T10:00:00+0000'}};
			return {status: 404, body: {error: {message: `unexpected ${c.method} ${c.path}`, code: 803}}};
		});
		let closed = 0;
		const statuses = [];
		const r = await ig.publishReel({
			...AUTH,
			file: VIDEO,
			caption: 'Test reel #ai',
			isAiGenerated: true,
			trial: 'MANUAL',
			thumbOffsetMs: 1500,
			probe: okProbe,
			pollMs: 1,
			publicUrlFor: async (f) => {
				assert.equal(f, VIDEO);
				return {url: 'https://fancy-words.trycloudflare.com/media/abc.mp4', close: () => closed++};
			},
			onStatus: (s) => statuses.push(s),
		});
		assert.deepEqual(r, {mediaId: 'M1', permalink: 'https://www.instagram.com/reel/ABC/', containerId: 'C1', shortcode: 'ABC', timestamp: '2026-12-10T10:00:00+0000'});
		assert.equal(closed, 1);

		const create = calls[0].form;
		assert.equal(create.media_type, 'REELS');
		assert.equal(create.video_url, 'https://fancy-words.trycloudflare.com/media/abc.mp4');
		assert.equal(create.is_ai_generated, 'true');
		assert.equal(create.thumb_offset, '1500');
		assert.deepEqual(JSON.parse(create.trial_params), {graduation_strategy: 'MANUAL'});
		assert.equal(create.access_token, undefined);
		assert.equal(calls.find((c) => c.path.endsWith('/media_publish')).form.creation_id, 'C1');
		assert.equal(polls, 3);

		assert.ok(statuses.includes('Creating container'));
		assert.equal(statuses.filter((s) => s === 'Instagram is processing the video (IN_PROGRESS)').length, 2);
		assert.ok(statuses.indexOf('Publishing') > statuses.indexOf('Creating container'));
		for (const c of calls) assert.ok(!c.url.href.includes(TOKEN), 'token in URL');
	});

	test('closes the tunnel and explains the error when processing fails', async () => {
		mockFetch((c) => {
			if (c.path === v(`${IG_ID}/media`)) return {body: {id: 'C9'}};
			if (c.path === v('C9')) return {body: {status_code: 'ERROR', status: 'Error: Media upload has failed with error code 2207026'}};
			throw new Error(`unexpected ${c.path}`);
		});
		let closed = 0;
		await assert.rejects(
			ig.publishReel({...AUTH, file: VIDEO, probe: okProbe, pollMs: 1, publicUrlFor: async () => ({url: 'https://a-b.trycloudflare.com/v.mp4', close: async () => closed++})}),
			/could not process the video.*2207026.*H\.264/,
		);
		assert.equal(closed, 1);
		assert.ok(!calls.some((c) => c.path.endsWith('/media_publish')));
	});

	test('closes the tunnel when the container never finishes', async () => {
		mockFetch((c) => (c.method === 'POST' ? {body: {id: 'C5'}} : {body: {status_code: 'IN_PROGRESS'}}));
		let closed = 0;
		await assert.rejects(
			ig.publishReel({...AUTH, file: VIDEO, probe: okProbe, pollMs: 1, timeoutMs: 20, publicUrlFor: async () => ({url: 'https://a-b.trycloudflare.com/v.mp4', close: () => closed++})}),
			/still processing the video/,
		);
		assert.equal(closed, 1);
	});

	test('Facebook Login: resumable upload of the local file through rupload', async () => {
		const size = fs.statSync(VIDEO).size;
		mockFetch((c) => {
			if (c.url.host === 'graph.facebook.com' && c.method === 'POST' && c.path === v(`${IG_ID}/media`)) return {body: {id: 'C2'}};
			if (c.url.host === 'rupload.facebook.com') return {body: {success: true, message: 'Upload successful.'}};
			if (c.path === v('C2')) return {body: {status_code: 'FINISHED'}};
			if (c.path === v(`${IG_ID}/media_publish`)) return {body: {id: 'M2'}};
			if (c.path === v('M2')) return {body: {permalink: 'https://www.instagram.com/reel/XYZ/'}};
			throw new Error(`unexpected ${c.url.href}`);
		});
		const r = await ig.publishReel({
			...FB_AUTH,
			file: VIDEO,
			probe: okProbe,
			pollMs: 1,
			publicUrlFor: () => {
				throw new Error('must not open a tunnel on the Facebook path');
			},
		});
		assert.equal(r.mediaId, 'M2');
		assert.equal(r.containerId, 'C2');
		assert.equal(r.permalink, 'https://www.instagram.com/reel/XYZ/');
		assert.equal(calls[0].form.upload_type, 'resumable');
		assert.equal(calls[0].form.video_url, undefined);
		const up = calls.find((c) => c.url.host === 'rupload.facebook.com');
		assert.equal(up.path, `/ig-api-upload/${API_VERSION}/C2`);
		assert.equal(up.headers.authorization, `OAuth ${FB_AUTH.token}`);
		assert.equal(up.headers.offset, '0');
		assert.equal(up.headers.file_size, String(size));
		assert.equal(up.body.length, size);
	});

	test('validates the video before any network call', async () => {
		forbidFetch();
		await assert.rejects(ig.publishReel({...AUTH, file: VIDEO, probe: () => ({duration: 1.2, width: 1080}), publicUrlFor: async () => ({url: 'x'})}), /at least 3 s/);
		await assert.rejects(ig.publishReel({...AUTH, file: path.join(SANDBOX, 'missing.mp4')}), /does not exist/);
		await assert.rejects(ig.publishReel({...AUTH, file: VIDEO, probe: okProbe}), /publicUrlFor/);
	});

	test('dry run touches neither the network nor the tunnel', async () => {
		forbidFetch();
		const statuses = [];
		const r = await ig.publishReel({
			file: VIDEO,
			caption: 'dry',
			trial: 'MANUAL',
			probe: okProbe,
			dryRun: true,
			publicUrlFor: () => {
				throw new Error('tunnel opened in dry run');
			},
			onStatus: (s) => statuses.push(s),
		});
		assert.match(r.mediaId, /^dry_[0-9a-f]+$/);
		assert.equal(r.permalink, 'https://www.instagram.com/reel/dry/');
		assert.ok(statuses.some((s) => /dry run/i.test(s)));
	});

	test('publishLimit reads quota_usage and config', async () => {
		mockFetch(() => ({body: {data: [{quota_usage: 3, config: {quota_total: 100, quota_duration: 86400}}]}}));
		assert.deepEqual(await ig.publishLimit(AUTH), {used: 3, total: 100});
		assert.equal(calls[0].path, v(`${IG_ID}/content_publishing_limit`));
		assert.equal(calls[0].url.searchParams.get('fields'), 'quota_usage,config');
	});
});

// ------------------------------------------------------------------ insights

describe('insights', () => {
	test('parseInsights reads values[0] and total_value, empty data is null', () => {
		const raw = ig.parseInsights({
			data: [
				{name: 'views', values: [{value: 120}]},
				{name: 'reach', total_value: {value: 90}},
				{name: 'shares', values: []},
				{name: 'likes', values: [{value: 0}]},
			],
		});
		assert.deepEqual(raw, {views: 120, reach: 90, shares: null, likes: 0});
		const mapped = ig.mapInsights(raw);
		assert.equal(mapped.views, 120);
		assert.equal(mapped.shares, null);
		assert.equal(mapped.likes, 0);
		assert.equal(mapped.skipRate, null);
	});

	test('fetchInsights falls back to one metric at a time and skips unsupported ones', async () => {
		const values = {views: 5000, reach: 3200, likes: 210, comments: 12, saved: 30, shares: 18, total_interactions: 270, ig_reels_avg_watch_time: 6400};
		mockFetch((c) => {
			const metric = c.url.searchParams.get('metric');
			if (metric.includes(',')) return metaError(400, {message: '(#100) metric[9] must be one of the following values: views, reach, likes', code: 100});
			if (metric === 'reels_skip_rate') return metaError(400, {message: '(#100) The metric reels_skip_rate is not supported', code: 100});
			if (metric === 'ig_reels_video_view_total_time') return {body: {data: [{name: metric, period: 'lifetime', values: []}]}};
			return {body: {data: [{name: metric, period: 'lifetime', values: [{value: values[metric]}]}]}};
		});
		const r = await ig.fetchInsights('M1', AUTH);
		assert.deepEqual(r, {
			views: 5000,
			reach: 3200,
			likes: 210,
			comments: 12,
			saved: 30,
			shares: 18,
			totalInteractions: 270,
			avgWatchTimeMs: 6400,
			totalWatchTimeMs: null,
			skipRate: null,
		});
		assert.equal(calls.length, 1 + ig.INSIGHT_METRICS.length);
		assert.equal(calls[0].path, v('M1/insights'));
	});

	test('fetchInsights rethrows errors that are not about metrics', async () => {
		mockFetch(() => metaError(400, {message: 'Error validating access token: Session has expired', code: 190, error_subcode: 463}));
		await assert.rejects(ig.fetchInsights('M1', AUTH), /Session has expired.*code 190\/463.*reconnect Instagram/);
		assert.equal(calls.length, 1);
	});

	test('fetchAccountReach splits reach by follow_type', async () => {
		mockFetch((c) => {
			const p = c.url.searchParams;
			if (p.get('metric') === 'reach') {
				assert.equal(p.get('breakdown'), 'follow_type');
				assert.equal(p.get('metric_type'), 'total_value');
				assert.equal(p.get('period'), 'day');
				assert.equal(Number(p.get('until')) - Number(p.get('since')), 7 * 86400);
				return {
					body: {
						data: [
							{
								name: 'reach',
								period: 'day',
								total_value: {
									value: 1000,
									breakdowns: [
										{
											dimension_keys: ['follow_type'],
											results: [
												{dimension_values: ['FOLLOWER'], value: 150},
												{dimension_values: ['NON_FOLLOWER'], value: 840},
												{dimension_values: ['UNKNOWN'], value: 10},
											],
										},
									],
								},
							},
						],
					},
				};
			}
			return {body: {data: [{name: 'views', total_value: {value: 2500}}]}};
		});
		const r = await ig.fetchAccountReach({days: 7, ...AUTH});
		assert.deepEqual(r, {follower: 150, nonFollower: 840, unknown: 10, total: 1000, views: 2500, days: 7});
	});

	test('parseFollowTypeBreakdown with no data gives nulls', () => {
		assert.deepEqual(ig.parseFollowTypeBreakdown({data: []}), {follower: null, nonFollower: null, unknown: null, total: null});
	});

	test('dry-run numbers are deterministic per id', async () => {
		forbidFetch();
		const a = await ig.fetchInsights('M42', {dryRun: true});
		assert.deepEqual(await ig.fetchInsights('M42', {dryRun: true}), a);
		assert.notDeepEqual(await ig.fetchInsights('M43', {dryRun: true}), a);
		assert.ok(a.views > 0 && a.reach <= a.views);
		const reach = await ig.fetchAccountReach({days: 7, dryRun: true});
		assert.equal(reach.total, reach.follower + reach.nonFollower + reach.unknown);
		assert.equal((await ig.listComments('M42', {dryRun: true})).length, 2);
		assert.match((await ig.privateReply({commentId: 'c1', text: 'thanks!', dryRun: true})).messageId, /^dry_msg_/);
	});
});

// ------------------------------------------------------------------ media & comments

describe('media and comments', () => {
	test('listRecentMedia requests the right fields and maps rows', async () => {
		mockFetch(() => ({body: {data: [{id: '1', caption: 'c', media_type: 'VIDEO', media_product_type: 'REELS', permalink: 'p', timestamp: 't', like_count: 4, comments_count: 1}, {id: '2'}]}}));
		const r = await ig.listRecentMedia({limit: 10, ...AUTH});
		assert.equal(calls[0].url.searchParams.get('limit'), '10');
		assert.equal(r[0].like_count, 4);
		assert.deepEqual(r[1], {id: '2', caption: '', media_type: null, media_product_type: null, permalink: null, timestamp: null, like_count: null, comments_count: null});
	});

	test('listComments maps username from either field', async () => {
		mockFetch(() => ({body: {data: [{id: 'c1', text: 'hi', username: 'amy', timestamp: 't1', from: {id: 'u1', username: 'amy'}}, {id: 'c2', text: 'yo', timestamp: 't2', from: {id: 'u2', username: 'bob'}}]}}));
		const r = await ig.listComments('M1', AUTH);
		assert.equal(calls[0].path, v('M1/comments'));
		assert.equal(calls[0].url.searchParams.get('limit'), '50');
		assert.deepEqual(
			r.map((c) => [c.id, c.text, c.username, c.timestamp]),
			[
				['c1', 'hi', 'amy', 't1'],
				['c2', 'yo', 'bob', 't2'],
			],
		);
	});

	test('privateReply posts {recipient:{comment_id}, message:{text}} as JSON', async () => {
		mockFetch(() => ({body: {recipient_id: 'r1', message_id: 'mid.1'}}));
		const r = await ig.privateReply({commentId: 'c77', text: ' Thanks for watching! ', ...AUTH});
		assert.deepEqual(r, {messageId: 'mid.1', recipientId: 'r1'});
		assert.equal(calls[0].method, 'POST');
		assert.equal(calls[0].path, v(`${IG_ID}/messages`));
		assert.deepEqual(calls[0].json, {recipient: {comment_id: 'c77'}, message: {text: 'Thanks for watching!'}});
	});

	test('privateReply surfaces permission errors with a hint', async () => {
		mockFetch(() => metaError(403, {message: '(#10) Application does not have permission for this action', code: 10, error_subcode: 2018336}));
		await assert.rejects(ig.privateReply({commentId: 'c1', text: 'hi', ...AUTH}), /does not have permission.*instagram_business_manage_messages/);
		await assert.rejects(ig.privateReply({commentId: 'c1', text: 'x'.repeat(1001), ...AUTH}), /at most 1000/);
	});
});

// ------------------------------------------------------------------ connection (sandboxed secret store)

describe('connection', () => {
	test('describeSecret computes days left and the refresh flag', () => {
		const now = Date.UTC(2026, 11, 10);
		const day = 86400000;
		assert.equal(ig.describeSecret(null).connected, false);
		const s = ig.describeSecret({access_token: 'x', host: 'graph.instagram.com', username: 'u', expires_at: now + 10.5 * day}, now);
		assert.equal(s.daysLeft, 10);
		assert.equal(s.needsRefreshSoon, true);
		assert.equal(ig.describeSecret({access_token: 'x', expires_at: now + 40 * day}, now).needsRefreshSoon, false);
		assert.equal(ig.describeSecret({access_token: 'x', host: 'graph.facebook.com', expires_at: null}, now).daysLeft, null);
	});

	test('account types compare case-insensitively', () => {
		assert.equal(ig.isProfessional('Media_Creator'), true);
		assert.equal(ig.isProfessional('business'), true);
		assert.equal(ig.isProfessional('PERSONAL'), false);
	});

	test('status() does not throw when nothing is configured', async () => {
		const s = await ig.status();
		assert.equal(s.connected, false);
	});

	test('connectWithToken rejects personal accounts and stores nothing', async () => {
		mockFetch(() => ({body: {user_id: IG_ID, username: 'me_personal', account_type: 'PERSONAL'}}));
		await assert.rejects(ig.connectWithToken({accessToken: TOKEN}), /personal account.*professional/);
		assert.equal((await ig.status()).connected, false);
	});

	test('connect → status → refresh → disconnect round trip', async () => {
		mockFetch(() => ({body: {user_id: IG_ID, id: 'asid', username: 'shorts_lab', account_type: 'Media_Creator', followers_count: 10, media_count: 3}}));
		const profile = await ig.connectWithToken({accessToken: ` Bearer ${TOKEN} `});
		assert.deepEqual(profile, {username: 'shorts_lab', account_type: 'MEDIA_CREATOR', ig_user_id: IG_ID, followers_count: 10, media_count: 3, profile_picture_url: null});
		assert.equal(calls[0].path, v('me'));
		assert.equal(calls[0].url.searchParams.get('fields'), 'user_id,username,account_type,profile_picture_url,followers_count,media_count');

		const st = await ig.status();
		assert.equal(st.connected, true);
		assert.equal(st.username, 'shorts_lab');
		assert.ok(st.daysLeft >= 59 && st.daysLeft <= 60);
		assert.equal(st.needsRefreshSoon, false);

		forbidFetch();
		assert.deepEqual(await ig.refreshIfNeeded(), {refreshed: false, expiresAt: st.expiresAt, reason: 'not due yet'});

		mockFetch(() => ({body: {access_token: `${TOKEN}NEW`, token_type: 'bearer', expires_in: 5184000}}));
		const r = await ig.refreshIfNeeded({force: true});
		assert.equal(r.refreshed, true);
		assert.equal(calls[0].url.href.split('?')[0], 'https://graph.instagram.com/refresh_access_token');
		assert.equal(calls[0].url.searchParams.get('grant_type'), 'ig_refresh_token');
		assert.equal(calls[0].url.searchParams.get('access_token'), TOKEN);
		assert.ok(Math.abs(r.expiresAt - (Date.now() + 5184000 * 1000)) < 5000);

		await ig.disconnect();
		assert.equal((await ig.status()).connected, false);
	});

	test('Facebook Login needs a numeric IG user id', async () => {
		forbidFetch();
		await assert.rejects(ig.connectWithToken({accessToken: FB_AUTH.token, host: 'graph.facebook.com'}), /Instagram user id/);
	});

	test('connectDemo returns a profile without storing anything', async () => {
		assert.equal(ig.connectDemo().demo, true);
		assert.equal((await ig.status()).connected, false);
	});
});

// ------------------------------------------------------------------ tunnel

describe('tunnel', () => {
	const LOG = [
		'2026-12-10T10:00:00Z INF Thank you for trying Cloudflare Tunnel.',
		'2026-12-10T10:00:00Z INF Requesting new quick Tunnel on trycloudflare.com...',
		'2026-12-10T10:00:02Z INF +--------------------------------------------------------------------------------------------+',
		'2026-12-10T10:00:02Z INF |  Your quick Tunnel has been created! Visit it at (it may take some time to be reachable):  |',
		'2026-12-10T10:00:02Z INF |  https://Stated-Harbor-Plenty-Wizard.trycloudflare.com                                     |',
		'2026-12-10T10:00:02Z INF +--------------------------------------------------------------------------------------------+',
		'2026-12-10T10:00:04Z INF Registered tunnel connection connIndex=0 connection=abc location=bom01 protocol=quic',
	].join('\n');

	test('parseTunnelUrl finds the quick-tunnel URL', () => {
		assert.equal(tunnel.parseTunnelUrl(LOG), 'https://stated-harbor-plenty-wizard.trycloudflare.com');
	});

	test('parseTunnelUrl ignores the API endpoint and returns null without a URL', () => {
		assert.equal(tunnel.parseTunnelUrl('ERR failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel": dial tcp: i/o timeout'), null);
		assert.equal(tunnel.parseTunnelUrl(''), null);
		assert.equal(tunnel.parseTunnelUrl(null), null);
	});

	test('isRegistered and assetsFor', () => {
		assert.equal(tunnel.isRegistered(LOG), true);
		assert.equal(tunnel.isRegistered('INF Requesting new quick Tunnel'), false);
		assert.deepEqual(tunnel.assetsFor('win32', 'x64'), ['cloudflared-windows-amd64.exe']);
		assert.deepEqual(tunnel.assetsFor('linux', 'arm64'), ['cloudflared-linux-arm64']);
		assert.equal(tunnel.assetsFor('darwin', 'x64')[0], 'cloudflared-darwin-amd64.tgz');
		assert.throws(() => tunnel.assetsFor('aix', 'ppc64'), /No cloudflared build/);
	});

	// A stand-in for cloudflared: a node process that prints the same log lines and stays alive.
	const fakeArgs = (lines) => ['-e', `const l=${JSON.stringify(lines)};let i=0;const t=setInterval(()=>{if(i<l.length)process.stderr.write(l[i++]+'\\n')},20);`];
	const alive = (pid) => {
		try {
			process.kill(pid, 0);
			return true;
		} catch {
			return false;
		}
	};

	test('openTunnel resolves with the URL after the health check and close() kills the process', async () => {
		const checked = [];
		const t = await tunnel.openTunnel(4321, {
			bin: process.execPath,
			args: fakeArgs(LOG.split('\n')),
			check: async (u) => (checked.push(u), {ok: true, status: 200}),
		});
		assert.equal(t.url, 'https://stated-harbor-plenty-wizard.trycloudflare.com');
		assert.deepEqual(checked, ['https://stated-harbor-plenty-wizard.trycloudflare.com/api/health']);
		assert.equal(alive(t.pid), true);
		await t.close();
		assert.equal(alive(t.pid), false);
	});

	test('openTunnel kills the process when the tunnel never becomes reachable', async () => {
		const err = await tunnel
			.openTunnel(4321, {bin: process.execPath, args: fakeArgs(LOG.split('\n')), verifyMs: 100, check: async () => ({ok: false, status: 502})})
			.catch((e) => e);
		assert.match(err.message, /did not become reachable.*HTTP 502/);
		assert.equal(tunnel._internal.live.size, 0, 'a cloudflared process was left running');
	});

	test('openTunnel fails clearly when cloudflared exits early', async () => {
		await assert.rejects(tunnel.openTunnel(4321, {bin: process.execPath, args: ['-e', 'console.error("ERR failed to request quick Tunnel"); process.exit(1)'], check: async () => ({ok: true})}), /exited \(code 1\).*failed to request quick Tunnel/);
	});

	test('openTunnel rejects bad ports', async () => {
		await assert.rejects(tunnel.openTunnel(0, {bin: process.execPath}), /invalid port/);
	});
});
