// Instagram publishing and analytics through Meta's Graph API.
//
// Two login paths are supported, chosen by the token's host:
//   graph.instagram.com  "Instagram API with Instagram Login". 60-day token, refreshable. Reels are
//                        uploaded from a public video_url, so publishing needs publicUrlFor(file)
//                        (the app server opens a temporary tunnel).
//   graph.facebook.com   Facebook Login for Business / Unified Login. Needs the IG user id. Reels are
//                        uploaded straight from disk through rupload.facebook.com (resumable).
//
// The token lives in the DPAPI-protected secret 'instagram-token' and is never logged. Every Graph
// call goes through graph(), which sends it as an Authorization: Bearer header (accepted by both
// hosts), so it never appears in URLs, logs or error messages.
//
// SHORTS_DRY_RUN=1 makes publishing, insights and comments return fake data without network access.
import {spawnSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {deleteSecret, getSecret, setSecret, updateSecret} from '../secrets.mjs';
import {currentAccount, scopedKey} from '../account.mjs';

export const API_VERSION = process.env.IG_API_VERSION || 'v24.0';
export const DRY_RUN = process.env.SHORTS_DRY_RUN === '1';
export const SECRET = 'instagram-token';
/** The token for the current brand (see app/lib/account.mjs); the main brand uses SECRET itself. */
const secretName = () => scopedKey(SECRET);

const IG_HOST = 'graph.instagram.com';
const FB_HOST = 'graph.facebook.com';
const HOSTS = [IG_HOST, FB_HOST];
const RUPLOAD = 'https://rupload.facebook.com/ig-api-upload';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

const DAY = 24 * 60 * 60 * 1000;
const TOKEN_DAYS = 60;
const REFRESH_WITHIN_DAYS = 15;
const MAX_BYTES = 300 * 1024 * 1024;
const MIN_SECONDS = 3;
const MAX_SECONDS = 15 * 60;
const MAX_WIDTH = 1920;
const MAX_CAPTION = 2200;
const MAX_HASHTAGS = 30;
const MAX_DM = 1000;
const TRIALS = ['MANUAL', 'SS_PERFORMANCE'];
const PROFESSIONAL = ['BUSINESS', 'MEDIA_CREATOR', 'CREATOR'];
const RETRY_CODES = [1, 2, 4, 17, 32, 613];

export const INSIGHT_METRICS = [
	'views',
	'reach',
	'likes',
	'comments',
	'saved',
	'shares',
	'total_interactions',
	'ig_reels_avg_watch_time',
	'ig_reels_video_view_total_time',
	'reels_skip_rate',
];
const INSIGHT_KEYS = {
	views: 'views',
	reach: 'reach',
	likes: 'likes',
	comments: 'comments',
	saved: 'saved',
	shares: 'shares',
	total_interactions: 'totalInteractions',
	ig_reels_avg_watch_time: 'avgWatchTimeMs',
	ig_reels_video_view_total_time: 'totalWatchTimeMs',
	reels_skip_rate: 'skipRate',
};

// Tunables; tests shrink the delays.
const settings = {retryBaseMs: 1000, retryMaxMs: 30000, maxRetries: 3, requestTimeoutMs: 60000, uploadTimeoutMs: 15 * 60 * 1000};

const log = (...a) => console.log('[instagram]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const say = (onStatus, text) => {
	try {
		onStatus?.(text);
	} catch {
		/* a UI callback must never break a publish */
	}
};

// ------------------------------------------------------------------ pure helpers

/** Removes the token (and anything token-shaped) from text that might be shown or logged. */
export function redact(text, token) {
	let s = String(text ?? '');
	if (token && token.length >= 8) s = s.split(token).join('***');
	return s.replace(/(access_token=)[^&\s"']+/gi, '$1***').replace(/\b(?:IG[A-Za-z]{2}|EAA)[A-Za-z0-9_-]{40,}/g, '***');
}

/** Exponential backoff with jitter: base·2^attempt, capped, plus up to 25 %. */
export function backoff(attempt, {base = settings.retryBaseMs, max = settings.retryMaxMs, rand = Math.random} = {}) {
	return Math.round(Math.min(max, base * 2 ** attempt) * (1 + 0.25 * rand()));
}

// Short hints for publish failures Meta reports by subcode.
const SUBCODE_HINTS = {
	2207003: 'Instagram timed out downloading the video from the public URL.',
	2207004: 'Instagram could not download the video from the public URL.',
	2207052: 'Instagram could not download the video from the public URL.',
	2207020: 'The upload container expired; publish again.',
	2207026: 'Instagram does not accept this video format; export H.264 + AAC in an MP4.',
	2207042: 'The account hit the publishing limit (about 100 API posts per 24 h).',
};

/** Turns a failed response into a readable Error without the token. */
export function parseGraphError(status, data, text, token) {
	const e = data?.error;
	if (e && typeof e === 'object') {
		const user = e.error_user_msg && e.error_user_msg !== e.message ? ` – ${e.error_user_msg}` : '';
		const code = `code ${e.code ?? '?'}${e.error_subcode ? `/${e.error_subcode}` : ''}`;
		let hint = SUBCODE_HINTS[e.error_subcode] ? ` ${SUBCODE_HINTS[e.error_subcode]}` : '';
		if (e.code === 190) hint += ' The access token is invalid or expired; reconnect Instagram with a new token.';
		const err = new Error(redact(`Instagram API: ${e.message || e.type || 'unknown error'}${user} (${code}).${hint}`, token));
		return Object.assign(err, {
			status,
			code: e.code,
			subcode: e.error_subcode,
			type: e.type,
			isTransient: Boolean(e.is_transient),
			fbtraceId: e.fbtrace_id,
		});
	}
	if (data?.debug_info) {
		// rupload.facebook.com error shape
		const d = data.debug_info;
		const err = new Error(redact(`Instagram upload: ${d.message || d.type || 'failed'} (HTTP ${status})`, token));
		return Object.assign(err, {status, isTransient: Boolean(d.retriable)});
	}
	const snippet = String(text || '')
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 200);
	return Object.assign(new Error(redact(`Instagram API: HTTP ${status}${snippet ? `: ${snippet}` : ''}`, token)), {status});
}

const isRetryable = (status, err) => status >= 500 || status === 429 || RETRY_CODES.includes(err.code) || err.isTransient;

const encodeValue = (v) => (typeof v === 'object' ? JSON.stringify(v) : String(v));

/** Counts #hashtags the way Instagram does (letters, digits, underscore). */
export const countHashtags = (text) => (String(text || '').match(/#[\p{L}\p{N}_]+/gu) || []).length;

export function validateCaption(caption) {
	const c = String(caption ?? '');
	const len = [...c].length;
	if (len > MAX_CAPTION) throw new Error(`The caption is ${len} characters; Instagram allows at most ${MAX_CAPTION}.`);
	const tags = countHashtags(c);
	if (tags > MAX_HASHTAGS) throw new Error(`The caption has ${tags} hashtags; Instagram allows at most ${MAX_HASHTAGS}.`);
	return c;
}

/**
 * Form parameters for POST /<IG_ID>/media (Reels). All values are strings, ready for form encoding.
 * Pass videoUrl for the Instagram Login path or uploadType:'resumable' for the rupload path.
 */
export function buildContainerParams({videoUrl, uploadType, caption, shareToFeed = true, thumbOffsetMs, coverUrl, audioName, isAiGenerated = false, trial = null} = {}) {
	if (trial != null && !TRIALS.includes(trial)) throw new Error(`trial must be null, 'MANUAL' or 'SS_PERFORMANCE' (got ${JSON.stringify(trial)})`);
	const p = {media_type: 'REELS'};
	if (uploadType === 'resumable') p.upload_type = 'resumable';
	else if (videoUrl) p.video_url = String(videoUrl);
	else throw new Error('buildContainerParams: videoUrl or uploadType:"resumable" is required');
	const c = validateCaption(caption);
	if (c) p.caption = c;
	p.share_to_feed = shareToFeed ? 'true' : 'false';
	if (thumbOffsetMs != null) {
		const t = Number(thumbOffsetMs);
		if (!Number.isFinite(t) || t < 0) throw new Error(`thumbOffsetMs must be a non-negative number of milliseconds (got ${thumbOffsetMs})`);
		p.thumb_offset = String(Math.round(t));
	}
	if (coverUrl) p.cover_url = String(coverUrl);
	if (audioName) p.audio_name = String(audioName);
	if (isAiGenerated) p.is_ai_generated = 'true';
	if (trial) p.trial_params = JSON.stringify({graduation_strategy: trial});
	return p;
}

/** Throws a readable error when the probed video breaks Reels limits. meta may be null (no ffprobe). */
export function checkVideoMeta(meta, sizeBytes, {thumbOffsetMs} = {}) {
	if (sizeBytes != null) {
		if (sizeBytes === 0) throw new Error('The video file is empty.');
		if (sizeBytes > MAX_BYTES) throw new Error(`The video is ${(sizeBytes / 1048576).toFixed(0)} MB; Instagram Reels must be 300 MB or smaller.`);
	}
	if (!meta) return;
	const d = meta.duration;
	if (d != null) {
		if (d < MIN_SECONDS) throw new Error(`The video is ${d.toFixed(1)} s long; Reels must be at least ${MIN_SECONDS} s.`);
		if (d > MAX_SECONDS) throw new Error(`The video is ${(d / 60).toFixed(1)} min long; Reels can be at most 15 min.`);
		if (thumbOffsetMs != null && thumbOffsetMs > d * 1000) throw new Error(`thumbOffsetMs (${thumbOffsetMs}) is past the end of the video (${Math.round(d * 1000)} ms).`);
	}
	if (meta.width != null && meta.width > MAX_WIDTH) {
		throw new Error(`The video is ${meta.width} px wide; Instagram accepts at most ${MAX_WIDTH} px. Render at 1080x1920.`);
	}
}

/** Maps a Graph insights response ({data:[…]}) to {metricName: number|null}. Empty data stays null. */
export function parseInsights(body) {
	const out = {};
	for (const item of body?.data || []) {
		if (!item?.name) continue;
		let v = item.values?.[0]?.value;
		if (v === undefined) v = item.total_value?.value;
		out[item.name] = typeof v === 'number' && Number.isFinite(v) ? v : null;
	}
	return out;
}

/** Renames raw metric names to the camelCase shape fetchInsights returns; missing → null. */
export function mapInsights(raw) {
	const out = {};
	for (const [metric, key] of Object.entries(INSIGHT_KEYS)) out[key] = raw?.[metric] ?? null;
	return out;
}

/** Reads the follow_type breakdown of an account reach response. */
export function parseFollowTypeBreakdown(body) {
	const item = (body?.data || []).find((d) => d?.name === 'reach') || body?.data?.[0];
	const out = {follower: null, nonFollower: null, unknown: null, total: null};
	if (!item) return out;
	const tv = item.total_value || {};
	for (const b of tv.breakdowns || []) {
		for (const r of b.results || []) {
			const key = {FOLLOWER: 'follower', NON_FOLLOWER: 'nonFollower', UNKNOWN: 'unknown'}[String(r.dimension_values?.[0]).toUpperCase()];
			if (key && typeof r.value === 'number') out[key] = (out[key] ?? 0) + r.value;
		}
	}
	if (typeof tv.value === 'number') out.total = tv.value;
	else {
		const parts = [out.follower, out.nonFollower, out.unknown].filter((v) => v != null);
		out.total = parts.length ? parts.reduce((a, b) => a + b, 0) : null;
	}
	return out;
}

export const normalizeAccountType = (t) => (t == null ? null : String(t).trim().toUpperCase().replace(/[\s-]+/g, '_'));
export const isProfessional = (t) => PROFESSIONAL.includes(normalizeAccountType(t));

export function normalizeHost(host) {
	const h = String(host || IG_HOST)
		.trim()
		.toLowerCase()
		.replace(/^https?:\/\//, '')
		.replace(/\/.*$/, '');
	if (!HOSTS.includes(h)) throw new Error(`Unsupported Instagram API host "${host}". Use graph.instagram.com (Instagram Login) or graph.facebook.com (Facebook Login).`);
	return h;
}

/** Shapes the stored secret for status(). Pure; `now` is injectable. */
export function describeSecret(s, now = Date.now()) {
	if (!s?.access_token) {
		return {connected: false, username: null, account_type: null, host: null, igUserId: null, expiresAt: null, daysLeft: null, needsRefreshSoon: false, expired: false};
	}
	const expiresAt = s.expires_at ?? null;
	const daysLeft = expiresAt == null ? null : Math.max(0, Math.floor((expiresAt - now) / DAY));
	return {
		connected: true,
		username: s.username ?? null,
		account_type: s.account_type ?? null,
		host: s.host || IG_HOST,
		igUserId: s.ig_user_id ?? null,
		expiresAt,
		daysLeft,
		needsRefreshSoon: daysLeft != null && daysLeft < REFRESH_WITHIN_DAYS,
		expired: expiresAt != null && expiresAt <= now,
	};
}

// Deterministic pseudo-random numbers for dry runs, seeded by an id.
export function fakeNumbers(seed, count) {
	const out = [];
	let h = crypto.createHash('sha256').update(String(seed)).digest();
	while (out.length < count) {
		for (let i = 0; i + 4 <= h.length && out.length < count; i += 4) out.push(h.readUInt32BE(i) / 0xffffffff);
		h = crypto.createHash('sha256').update(h).digest();
	}
	return out;
}

export function fakeInsights(mediaId) {
	const [a, b, c, d, e, f, g, k] = fakeNumbers(`insights:${mediaId}`, 8);
	const views = 300 + Math.floor(a * 20000);
	const reach = Math.floor(views * (0.55 + 0.35 * b));
	const likes = Math.floor(views * (0.02 + 0.06 * c));
	const comments = Math.floor(likes * 0.08 * d);
	const saved = Math.floor(likes * 0.15 * e);
	const shares = Math.floor(likes * 0.2 * f);
	const avgWatchTimeMs = 2000 + Math.floor(g * 18000);
	return {
		views,
		reach,
		likes,
		comments,
		saved,
		shares,
		totalInteractions: likes + comments + saved + shares,
		avgWatchTimeMs,
		totalWatchTimeMs: avgWatchTimeMs * views,
		skipRate: Math.round((20 + 50 * k) * 10) / 10,
	};
}

// ------------------------------------------------------------------ Graph transport

/**
 * One Graph API request with retries.
 *   pathOrUrl  'me', '<id>/media' … (prefixed with https://<host>/<API_VERSION>/) or an absolute https URL.
 *   params     query string for GET/DELETE, form body for POST (objects are JSON-encoded).
 *   json       JSON body for POST (params then go to the query string).
 *   body       raw body (Buffer) for uploads; headers adds request headers.
 *   tokenIn    'bearer' (default) | 'oauth' (rupload) | 'query' (refresh_access_token) | 'none'.
 */
export async function graph(method, pathOrUrl, {params, json, body, headers = {}, token, host = IG_HOST, tokenIn = 'bearer', retries = settings.maxRetries, timeoutMs = settings.requestTimeoutMs} = {}) {
	method = String(method).toUpperCase();
	const absolute = /^https:\/\//i.test(pathOrUrl);
	const url = new URL(absolute ? pathOrUrl : `https://${normalizeHost(host)}/${API_VERSION}/${String(pathOrUrl).replace(/^\/+/, '')}`);
	const h = {...headers};
	let payload;
	const toQuery = method === 'GET' || method === 'DELETE' || json !== undefined || body !== undefined;
	if (params) {
		const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null);
		if (toQuery) for (const [k, v] of entries) url.searchParams.set(k, encodeValue(v));
		else payload = new URLSearchParams(entries.map(([k, v]) => [k, encodeValue(v)]));
	}
	if (json !== undefined) {
		h['content-type'] = 'application/json';
		payload = JSON.stringify(json);
	} else if (body !== undefined) payload = body;
	if (token && tokenIn === 'bearer') h.authorization = `Bearer ${token}`;
	else if (token && tokenIn === 'oauth') h.authorization = `OAuth ${token}`;
	else if (token && tokenIn === 'query') url.searchParams.set('access_token', token);

	for (let attempt = 0; ; attempt++) {
		let res;
		let text;
		try {
			res = await globalThis.fetch(url, {method, headers: h, body: payload, signal: AbortSignal.timeout(timeoutMs)});
			text = await res.text();
		} catch (e) {
			const why = e?.name === 'TimeoutError' ? `timed out after ${Math.round(timeoutMs / 1000)} s` : e?.cause?.code || e?.message || 'network error';
			if (attempt < retries) {
				await sleep(backoff(attempt));
				continue;
			}
			throw Object.assign(new Error(redact(`Instagram API: could not reach ${url.host} (${why})`, token)), {network: true});
		}
		let data = null;
		try {
			data = text ? JSON.parse(text) : {};
		} catch {
			/* non-JSON (e.g. an HTML 502 page) */
		}
		if (res.ok && data && !data.error) return data;
		const err = parseGraphError(res.status, data, text, token);
		if (attempt < retries && isRetryable(res.status, err)) {
			const ra = Number(res.headers.get('retry-after'));
			await sleep(Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, 60000) : backoff(attempt));
			continue;
		}
		throw err;
	}
}

// ------------------------------------------------------------------ auth context

/** {token, host, igUserId} from explicit overrides (tests, server) or the stored secret. */
function auth(o = {}) {
	if (o.token) return {token: o.token, host: normalizeHost(o.host), igUserId: o.igUserId ? String(o.igUserId) : null};
	const s = getSecret(secretName());
	if (!s?.access_token) throw new Error('Instagram is not connected. Paste an access token in Settings first.');
	return {token: s.access_token, host: normalizeHost(s.host), igUserId: s.ig_user_id ? String(s.ig_user_id) : null};
}

const igId = (a) => {
	if (a.igUserId) return a.igUserId;
	if (a.host === IG_HOST) return 'me';
	throw new Error('The Instagram user id is missing; reconnect Instagram and enter the IG user id.');
};

const call = (a, method, p, opts = {}) => graph(method, p, {...opts, token: a.token, host: a.host});
const isDry = (o) => o?.dryRun ?? DRY_RUN;

// ------------------------------------------------------------------ connection

function cleanToken(t) {
	const s = String(t || '')
		.trim()
		.replace(/^bearer\s+/i, '');
	if (!s) throw new Error('Paste an Instagram access token first.');
	if (/\s/.test(s) || s.length < 20) throw new Error("That doesn't look like an access token. Copy the whole token from the Meta App Dashboard.");
	return s;
}

/** Validates a token against the identity endpoint, rejects personal accounts and stores it. */
export async function connectWithToken({accessToken, host = IG_HOST, igUserId} = {}) {
	const token = cleanToken(accessToken);
	const h = normalizeHost(host);
	let profile;
	if (h === IG_HOST) {
		const me = await graph('GET', 'me', {token, host: h, params: {fields: 'user_id,username,account_type,profile_picture_url,followers_count,media_count'}});
		if (me.user_id == null && me.id == null) throw new Error('Instagram API: the token was accepted but no Instagram user id came back.');
		const type = normalizeAccountType(me.account_type);
		if (type && !isProfessional(type)) {
			throw new Error(
				`@${me.username || 'this account'} is a ${String(me.account_type).toLowerCase()} account. Switch it to a professional (Business or Creator) account in the Instagram app (Settings > Account type and tools), then generate a new token.`,
			);
		}
		profile = {
			username: me.username ?? null,
			account_type: type,
			ig_user_id: String(me.user_id ?? me.id),
			followers_count: me.followers_count ?? null,
			media_count: me.media_count ?? null,
			profile_picture_url: me.profile_picture_url ?? null,
		};
	} else {
		const id = String(igUserId ?? '').trim();
		if (!/^\d{5,}$/.test(id)) throw new Error('Facebook Login tokens need the Instagram user id (a long number, e.g. 17841400000000000).');
		const u = await graph('GET', id, {token, host: h, params: {fields: 'username,followers_count,media_count,profile_picture_url'}});
		profile = {
			username: u.username ?? null,
			// Only professional accounts are reachable through graph.facebook.com; the type isn't exposed there.
			account_type: 'PROFESSIONAL',
			ig_user_id: id,
			followers_count: u.followers_count ?? null,
			media_count: u.media_count ?? null,
			profile_picture_url: u.profile_picture_url ?? null,
		};
	}
	const now = Date.now();
	setSecret(secretName(), {
		access_token: token,
		host: h,
		ig_user_id: profile.ig_user_id,
		username: profile.username,
		account_type: profile.account_type,
		created_at: now,
		expires_at: h === IG_HOST ? now + TOKEN_DAYS * DAY : null,
		last_refresh: now,
	});
	log(`connected @${profile.username} (${profile.account_type}, ${h})`);
	return profile;
}

/** A fake profile for UI testing. Stores nothing. */
export function connectDemo() {
	return {
		username: 'demo_creator',
		account_type: 'MEDIA_CREATOR',
		ig_user_id: '17841400000000000',
		followers_count: 1234,
		media_count: 42,
		profile_picture_url: null,
		demo: true,
	};
}

/** Connection summary for the UI. Never throws. */
export async function status() {
	try {
		return describeSecret(getSecret(secretName()));
	} catch (e) {
		return {...describeSecret(null), error: `Could not read the stored Instagram token: ${e.message}`};
	}
}

const refreshing = new Map(); // brand -> in-flight refresh

/**
 * Instagram Login tokens only: refreshes when fewer than 15 days are left and the token is at least
 * 24 h old (Meta's rule), or always with force. Returns {refreshed, expiresAt, reason?}.
 */
export function refreshIfNeeded({force = false} = {}) {
	const brand = currentAccount();
	if (!refreshing.has(brand))
		refreshing.set(
			brand,
			doRefresh(force).finally(() => refreshing.delete(brand)),
		);
	return refreshing.get(brand);
}

async function doRefresh(force) {
	const s = getSecret(secretName());
	if (!s?.access_token) return {refreshed: false, expiresAt: null, reason: 'not connected'};
	const host = s.host || IG_HOST;
	if (host !== IG_HOST) return {refreshed: false, expiresAt: s.expires_at ?? null, reason: 'Facebook Login tokens are not refreshed here'};
	const now = Date.now();
	if (s.expires_at && s.expires_at <= now) {
		throw new Error(`The Instagram token expired on ${new Date(s.expires_at).toDateString()}. Generate a new token in the Meta App Dashboard and reconnect.`);
	}
	const age = now - (s.last_refresh || s.created_at || 0);
	const due = !s.expires_at || s.expires_at - now < REFRESH_WITHIN_DAYS * DAY;
	if (!force && !due) return {refreshed: false, expiresAt: s.expires_at, reason: 'not due yet'};
	if (!force && age < DAY) return {refreshed: false, expiresAt: s.expires_at, reason: 'token is less than 24 h old'};

	const r = await graph('GET', `https://${IG_HOST}/refresh_access_token`, {token: s.access_token, tokenIn: 'query', params: {grant_type: 'ig_refresh_token'}});
	if (!r.access_token) throw new Error('Instagram API: the refresh response did not include a token.');
	const expiresAt = Date.now() + (Number(r.expires_in) > 0 ? Number(r.expires_in) * 1000 : TOKEN_DAYS * DAY);
	updateSecret(secretName(), {access_token: r.access_token, expires_at: expiresAt, last_refresh: Date.now()});
	log(`token refreshed; valid until ${new Date(expiresAt).toISOString().slice(0, 10)}`);
	return {refreshed: true, expiresAt};
}

export async function disconnect() {
	deleteSecret(secretName());
	log('disconnected');
	return {connected: false};
}

// ------------------------------------------------------------------ publishing

export async function publishLimit(o = {}) {
	if (isDry(o)) return {used: 0, total: 100};
	const a = auth(o);
	const r = await call(a, 'GET', `${igId(a)}/content_publishing_limit`, {params: {fields: 'quota_usage,config'}});
	const d = r.data?.[0] || {};
	return {used: d.quota_usage ?? 0, total: d.config?.quota_total ?? 100};
}

const ffprobeCandidates = () => {
	const exe = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
	const out = (process.env.PATH || '').split(path.delimiter).filter(Boolean).map((d) => path.join(d.replace(/^"|"$/g, ''), exe));
	try {
		// Remotion's compositor package ships ffprobe.
		const nm = path.join(ROOT, 'node_modules', '@remotion');
		for (const d of fs.readdirSync(nm)) if (d.startsWith('compositor-')) out.push(path.join(nm, d, exe));
	} catch {
		/* no node_modules */
	}
	return out;
};

/** {duration, width, height, codec} from ffprobe, or null when ffprobe isn't installed. */
export function probeVideo(file) {
	const bin = ffprobeCandidates().find((p) => {
		try {
			return fs.statSync(p).isFile();
		} catch {
			return false;
		}
	});
	if (!bin) return null;
	const dir = path.dirname(bin);
	// Absolute path: ffprobe runs with cwd = its own folder (Remotion's build loads its libraries from there).
	const r = spawnSync(bin, ['-v', 'error', '-show_entries', 'format=duration:stream=width,height,codec_name,codec_type', '-of', 'json', path.resolve(file)], {
		encoding: 'utf8',
		windowsHide: true,
		timeout: 60000,
		cwd: dir,
		env: {...process.env, LD_LIBRARY_PATH: [dir, process.env.LD_LIBRARY_PATH].filter(Boolean).join(path.delimiter)},
	});
	if (r.error) return null;
	if (r.status !== 0) throw new Error(`ffprobe could not read ${path.basename(file)}: ${(r.stderr || '').trim().slice(0, 300) || `exit ${r.status}`}`);
	let j;
	try {
		j = JSON.parse(r.stdout);
	} catch {
		return null;
	}
	const v = (j.streams || []).find((s) => s.codec_type === 'video' || s.width) || {};
	const duration = Number(j.format?.duration);
	return {duration: Number.isFinite(duration) ? duration : null, width: v.width ?? null, height: v.height ?? null, codec: v.codec_name ?? null};
}

/** Polls the container until FINISHED. Throws on ERROR/EXPIRED/PUBLISHED or after timeoutMs. */
async function waitForContainer(a, containerId, {pollMs, timeoutMs, onStatus}) {
	const started = Date.now();
	for (;;) {
		const r = await call(a, 'GET', containerId, {params: {fields: 'status_code,status'}});
		const code = r.status_code || 'IN_PROGRESS';
		if (code === 'FINISHED') return r;
		if (code === 'ERROR') {
			const sub = Number(String(r.status || '').match(/\b(2207\d{3})\b/)?.[1]);
			throw new Error(`Instagram could not process the video: ${r.status || 'unknown error'}.${SUBCODE_HINTS[sub] ? ` ${SUBCODE_HINTS[sub]}` : ''}`);
		}
		if (code === 'EXPIRED') throw new Error('The upload container expired before it was published (containers last 24 h). Publish again.');
		if (code === 'PUBLISHED') throw new Error(`Container ${containerId} is already published.`);
		say(onStatus, `Instagram is processing the video (${code})`);
		if (Date.now() - started + pollMs > timeoutMs) {
			throw new Error(`Instagram is still processing the video after ${Math.round(timeoutMs / 60000)} min. Container ${containerId} may still finish; check Instagram before publishing again.`);
		}
		await sleep(pollMs);
	}
}

/** POST media_publish, retrying "media not ready" (9007) and recovering an ambiguous success. */
async function publishContainer(a, containerId, {pollMs, onStatus}) {
	for (let i = 0; ; i++) {
		try {
			const r = await call(a, 'POST', `${igId(a)}/media_publish`, {params: {creation_id: containerId}});
			if (!r.id) throw new Error('Instagram API: media_publish returned no media id.');
			return r.id;
		} catch (e) {
			if (e.code === 9007 && i < 3) {
				say(onStatus, 'Instagram says the video is not ready yet; retrying');
				await sleep(pollMs);
				continue;
			}
			// A retried request may have published already; Instagram then rejects the repeat.
			const st = await call(a, 'GET', containerId, {params: {fields: 'status_code'}}).catch(() => null);
			if (st?.status_code === 'PUBLISHED') {
				const recent = await call(a, 'GET', `${igId(a)}/media`, {params: {fields: 'id,timestamp', limit: 1}}).catch(() => null);
				const m = recent?.data?.[0];
				if (m?.id && Date.now() - Date.parse(m.timestamp) < 15 * 60 * 1000) return m.id;
			}
			throw e;
		}
	}
}

/**
 * Publishes a local video as a Reel. Returns {mediaId, permalink, containerId, shortcode, timestamp}.
 * Extra options: pollMs (15000), timeoutMs (10 min), probe(file) (defaults to ffprobe), dryRun,
 * and {token, host, igUserId} to bypass the stored secret.
 */
export async function publishReel(opts = {}) {
	const {
		file,
		caption = '',
		shareToFeed = true,
		thumbOffsetMs,
		coverUrl,
		audioName,
		isAiGenerated = false,
		trial = null,
		publicUrlFor,
		onStatus,
		pollMs = 15000,
		timeoutMs = 10 * 60 * 1000,
		probe = probeVideo,
	} = opts;
	if (!file) throw new Error('publishReel: no video file given.');
	let stat;
	try {
		stat = fs.statSync(file);
	} catch {
		throw new Error(`The video file does not exist: ${file}`);
	}
	say(onStatus, 'Checking the video');
	checkVideoMeta(null, stat.size);
	checkVideoMeta(probe ? probe(file) : null, stat.size, {thumbOffsetMs});
	const base = {caption, shareToFeed, thumbOffsetMs, coverUrl, audioName, isAiGenerated, trial};

	if (isDry(opts)) {
		let host = IG_HOST;
		try {
			host = auth(opts).host;
		} catch {
			/* not connected: fine for a dry run */
		}
		const params = host === FB_HOST ? buildContainerParams({...base, uploadType: 'resumable'}) : buildContainerParams({...base, videoUrl: '<public tunnel URL>'});
		log(`DRY RUN: would POST https://${host}/${API_VERSION}/<IG_ID>/media with`, params);
		say(onStatus, 'Dry run: nothing was uploaded');
		const rand = crypto.randomBytes(6).toString('hex');
		return {mediaId: `dry_${rand}`, permalink: 'https://www.instagram.com/reel/dry/', containerId: `dry_container_${rand}`, dryRun: true};
	}

	const a = auth(opts);
	const id = igId(a);
	let containerId;
	if (a.host === FB_HOST) {
		say(onStatus, 'Creating container');
		containerId = (await call(a, 'POST', `${id}/media`, {params: buildContainerParams({...base, uploadType: 'resumable'})})).id;
		if (!containerId) throw new Error('Instagram API: no container id returned.');
		say(onStatus, `Uploading the video (${(stat.size / 1048576).toFixed(1)} MB)`);
		const bytes = await fs.promises.readFile(file);
		const up = await graph('POST', `${RUPLOAD}/${API_VERSION}/${containerId}`, {
			token: a.token,
			tokenIn: 'oauth',
			headers: {offset: '0', file_size: String(bytes.length)},
			body: bytes,
			timeoutMs: settings.uploadTimeoutMs,
		});
		if (up.success === false || up.debug_info) throw parseGraphError(200, up, '', a.token);
		await waitForContainer(a, containerId, {pollMs, timeoutMs, onStatus});
	} else {
		if (typeof publicUrlFor !== 'function') throw new Error('publishReel: publicUrlFor(file) is required for Instagram Login tokens (the video must be at a public URL).');
		let pub;
		try {
			say(onStatus, 'Opening a public link for the video');
			pub = await publicUrlFor(file);
			if (!pub?.url) throw new Error('publicUrlFor() returned no URL.');
			say(onStatus, 'Creating container');
			containerId = (await call(a, 'POST', `${id}/media`, {params: buildContainerParams({...base, videoUrl: pub.url})})).id;
			if (!containerId) throw new Error('Instagram API: no container id returned.');
			await waitForContainer(a, containerId, {pollMs, timeoutMs, onStatus});
		} finally {
			try {
				await pub?.close?.();
			} catch {
				/* closing the tunnel must not hide the real result */
			}
		}
	}

	say(onStatus, 'Publishing');
	const mediaId = await publishContainer(a, containerId, {pollMs, onStatus});
	let info = {};
	try {
		info = await call(a, 'GET', mediaId, {params: {fields: 'permalink,shortcode,timestamp'}});
	} catch (e) {
		log(`published ${mediaId}, but could not read its permalink: ${e.message}`);
	}
	const permalink = info.permalink || (info.shortcode ? `https://www.instagram.com/reel/${info.shortcode}/` : null);
	say(onStatus, 'Published');
	log(`published reel ${mediaId}${permalink ? ` ${permalink}` : ''}`);
	return {mediaId, permalink, containerId, shortcode: info.shortcode ?? null, timestamp: info.timestamp ?? null};
}

// ------------------------------------------------------------------ analytics

const isMetricError = (e) => (e?.status === 400 || e?.code === 100) && /metric/i.test(e?.message || '');

/** Reel insights; metrics Instagram doesn't support for this media come back null. */
export async function fetchInsights(mediaId, o = {}) {
	if (!mediaId) throw new Error('fetchInsights: mediaId is required.');
	if (isDry(o)) return fakeInsights(mediaId);
	const a = auth(o);
	const get = (metrics) => call(a, 'GET', `${mediaId}/insights`, {params: {metric: metrics.join(',')}});
	let raw;
	try {
		raw = parseInsights(await get(INSIGHT_METRICS));
	} catch (e) {
		if (!isMetricError(e)) throw e;
		// One unsupported metric fails the whole request; ask for each metric on its own instead.
		raw = {};
		let firstOtherError = null;
		let anyOk = false;
		for (const m of INSIGHT_METRICS) {
			try {
				Object.assign(raw, parseInsights(await get([m])));
				anyOk = true;
			} catch (e2) {
				if (!isMetricError(e2)) firstOtherError ??= e2;
			}
		}
		if (!anyOk && firstOtherError) throw firstOtherError;
	}
	return mapInsights(raw);
}

/** Account reach for the last `days` (max 30), split by follower status. Data can lag up to 48 h. */
export async function fetchAccountReach({days = 7, ...o} = {}) {
	const d = Math.min(30, Math.max(1, Math.round(Number(days) || 7)));
	if (isDry(o)) {
		const [x, y, z] = fakeNumbers(`reach:${d}`, 3);
		const follower = Math.floor(200 * d * x);
		const nonFollower = Math.floor(900 * d * y);
		const unknown = Math.floor(20 * d * z);
		return {follower, nonFollower, unknown, total: follower + nonFollower + unknown, views: Math.floor((follower + nonFollower) * 1.6), days: d};
	}
	const a = auth(o);
	const until = Math.floor(Date.now() / 1000);
	const since = until - d * 86400;
	const id = igId(a);
	const r = await call(a, 'GET', `${id}/insights`, {params: {metric: 'reach', period: 'day', metric_type: 'total_value', breakdown: 'follow_type', since, until}});
	const out = parseFollowTypeBreakdown(r);
	// Views is a bonus: never fail the reach numbers because of it.
	let views = null;
	try {
		const v = await call(a, 'GET', `${id}/insights`, {params: {metric: 'views', period: 'day', metric_type: 'total_value', since, until}});
		views = parseInsights(v).views ?? null;
	} catch {
		/* not available for this account */
	}
	return {...out, views, days: d};
}

export async function listRecentMedia({limit = 25, ...o} = {}) {
	const n = Math.min(100, Math.max(1, Math.round(Number(limit) || 25)));
	if (isDry(o)) {
		return Array.from({length: Math.min(n, 3)}, (_, i) => ({
			id: `dry_media_${i + 1}`,
			caption: `Dry-run reel ${i + 1}`,
			media_type: 'VIDEO',
			media_product_type: 'REELS',
			permalink: 'https://www.instagram.com/reel/dry/',
			timestamp: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
			like_count: fakeInsights(`dry_media_${i + 1}`).likes,
			comments_count: fakeInsights(`dry_media_${i + 1}`).comments,
		}));
	}
	const a = auth(o);
	const r = await call(a, 'GET', `${igId(a)}/media`, {
		params: {fields: 'id,caption,media_type,media_product_type,permalink,timestamp,like_count,comments_count', limit: n},
	});
	return (r.data || []).map((m) => ({
		id: m.id,
		caption: m.caption ?? '',
		media_type: m.media_type ?? null,
		media_product_type: m.media_product_type ?? null,
		permalink: m.permalink ?? null,
		timestamp: m.timestamp ?? null,
		like_count: m.like_count ?? null,
		comments_count: m.comments_count ?? null,
	}));
}

// ------------------------------------------------------------------ comments

/** Newest top-level comments (up to 50). */
export async function listComments(mediaId, o = {}) {
	if (!mediaId) throw new Error('listComments: mediaId is required.');
	if (isDry(o)) {
		const [x] = fakeNumbers(`comments:${mediaId}`, 1);
		const now = Date.UTC(2026, 0, 1, 12);
		return [
			{id: `dry_c1_${mediaId}`, text: 'This is so good! Part 2?', username: 'demo_viewer', timestamp: new Date(now).toISOString(), fromId: 'dry_u1'},
			{id: `dry_c2_${mediaId}`, text: `Watched it ${2 + Math.floor(x * 5)} times`, username: 'another_viewer', timestamp: new Date(now - 3600e3).toISOString(), fromId: 'dry_u2'},
		];
	}
	const a = auth(o);
	const r = await call(a, 'GET', `${mediaId}/comments`, {params: {fields: 'id,text,username,timestamp,from', limit: 50}});
	return (r.data || []).map((c) => ({
		id: c.id,
		text: c.text ?? '',
		username: c.username ?? c.from?.username ?? null,
		timestamp: c.timestamp ?? null,
		fromId: c.from?.id ?? null,
	}));
}

/** Sends one private DM in reply to a comment (within 7 days, one per commenter). Returns {messageId}. */
export async function privateReply({commentId, text, ...o} = {}) {
	if (!commentId) throw new Error('privateReply: commentId is required.');
	const msg = String(text ?? '').trim();
	if (!msg) throw new Error('privateReply: the message is empty.');
	if ([...msg].length > MAX_DM) throw new Error(`The message is ${[...msg].length} characters; Instagram DMs allow at most ${MAX_DM}.`);
	if (isDry(o)) {
		log(`DRY RUN: would send a private reply to comment ${commentId} (${[...msg].length} chars)`);
		return {messageId: `dry_msg_${crypto.randomBytes(6).toString('hex')}`, recipientId: null, dryRun: true};
	}
	const a = auth(o);
	try {
		const r = await call(a, 'POST', `${igId(a)}/messages`, {json: {recipient: {comment_id: String(commentId)}, message: {text: msg}}});
		return {messageId: r.message_id ?? null, recipientId: r.recipient_id ?? null};
	} catch (e) {
		if ([3, 10, 200].includes(e.code) || /permission/i.test(e.message)) {
			e.message += ' Private replies need the instagram_business_manage_messages permission, and Advanced Access for commenters who are not app testers.';
		}
		throw e;
	}
}

// ------------------------------------------------------------------ test hooks

export const _internal = {
	settings,
	graph,
	auth,
	backoff,
	redact,
	parseGraphError,
	isRetryable,
	buildContainerParams,
	validateCaption,
	countHashtags,
	checkVideoMeta,
	probeVideo,
	parseInsights,
	mapInsights,
	parseFollowTypeBreakdown,
	normalizeAccountType,
	isProfessional,
	normalizeHost,
	describeSecret,
	fakeNumbers,
	fakeInsights,
	waitForContainer,
	publishContainer,
	SUBCODE_HINTS,
};
