// YouTube: OAuth (loopback redirect + PKCE), resumable upload, thumbnails, comments, stats and analytics.
// Node built-ins only. Tokens live in the encrypted secret store (../secrets.mjs) and are never logged.
//
// Facts this module relies on (Dec 2026):
// - Uploads draw from their own quota bucket of 100 per day per Google Cloud project. Other calls use the
//   10,000-unit daily quota: commentThreads.insert costs 50 units, videos.list 1. Quotas reset at midnight Pacific.
// - Uploads from unverified projects are no longer forced to private.
// - publishAt needs privacyStatus 'private'; YouTube makes the video public at that time, even if this PC is off.
// - Shorts are classified automatically (vertical, up to 3 minutes). There is no API flag for them.
// - Analytics data lags 48-72 hours.
// - A Google Cloud OAuth app left in "Testing" mode issues refresh tokens that die after 7 days.
import crypto from 'node:crypto';
import {currentAccount, scopedKey, withAccount} from '../account.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {deleteSecret, getSecret, setSecret, updateSecret} from '../secrets.mjs';

/** When true (env SHORTS_DRY_RUN=1), writes never touch the network and reads return fake, deterministic numbers. */
export const DRY_RUN = process.env.SHORTS_DRY_RUN === '1';

const CLIENT_KEY = 'youtube-client';
const TOKEN_BASE = 'youtube-token'; // one token per brand, see app/lib/account.mjs
const tokenKey = () => scopedKey(TOKEN_BASE);

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD_API = 'https://www.googleapis.com/upload/youtube/v3';
const ANALYTICS_URL = 'https://youtubeanalytics.googleapis.com/v2/reports';
const SHORTS_URL = 'https://youtube.com/shorts/';

const SCOPES = [
	'https://www.googleapis.com/auth/youtube.upload',
	'https://www.googleapis.com/auth/youtube.force-ssl',
	'https://www.googleapis.com/auth/yt-analytics.readonly',
	'https://www.googleapis.com/auth/youtube.readonly',
];

const STATE_TTL_MS = 10 * 60 * 1000;
const MAX_PENDING = 50;
const REFRESH_MARGIN_MS = 2 * 60 * 1000;
const CHUNK_UNIT = 256 * 1024;
const CHUNK_SIZE = 8 * 1024 * 1024;
const MAX_RETRIES = 5;
const API_RETRIES = 3;
const TRANSIENT = new Set([408, 429, 500, 502, 503, 504]);
const API_TIMEOUT_MS = 60 * 1000;
const CHUNK_TIMEOUT_MS = 15 * 60 * 1000;
const PUBLISH_MIN_LEAD_MS = 60 * 1000;
const TITLE_MAX = 100;
const DESCRIPTION_MAX = 5000;
const TAGS_MAX = 500;
const COMMENT_MAX = 10000;
const THUMBNAIL_MAX_BYTES = 2 * 1024 * 1024;
const STATS_BATCH = 50;
const LIFETIME_START = '2005-02-14';
const PRIVACY = ['public', 'private', 'unlisted'];

const BASE_METRICS = [
	'views',
	'engagedViews',
	'estimatedMinutesWatched',
	'averageViewDuration',
	'averageViewPercentage',
	'likes',
	'shares',
	'comments',
	'subscribersGained',
];
const RETENTION_METRICS = ['audienceWatchRatio', 'relativeRetentionPerformance'];
// Metrics we can drop (reported as null) if the Analytics API rejects them, instead of failing the whole report.
const OPTIONAL_METRICS = new Set(['engagedViews', 'relativeRetentionPerformance']);

const MSG = {
	notConfigured: 'YouTube is not set up — add your Google OAuth client JSON in Accounts',
	notConnected: 'YouTube is not connected — connect your channel in Accounts',
	expired:
		'YouTube login expired — reconnect in Accounts. (Google ended the saved login. If your Google Cloud OAuth app is ' +
		'still in "Testing" mode, its logins die after 7 days; set the app to "In production" to keep them.)',
};

const HINTS = {
	quotaExceeded: "The Google Cloud project's daily YouTube API quota is used up. It resets at midnight Pacific time.",
	insufficientPermissions:
		"The YouTube login is missing a permission. Disconnect and reconnect in Accounts, and tick every box on Google's consent screen.",
	ACCESS_TOKEN_SCOPE_INSUFFICIENT:
		"The YouTube login is missing a permission. Disconnect and reconnect in Accounts, and tick every box on Google's consent screen.",
	youtubeSignupRequired: 'This Google account has no YouTube channel yet. Create one at youtube.com, then reconnect.',
	channelNotFound: 'This Google account has no YouTube channel yet. Create one at youtube.com, then reconnect.',
};
const UPLOAD_HINTS = {
	quotaExceeded:
		'The daily YouTube upload quota for this Google Cloud project is used up (uploads have their own bucket of 100 per day). It resets at midnight Pacific time.',
	uploadLimitExceeded: "This channel has hit YouTube's upload limit for now. Try again in 24 hours.",
	invalidPublishAt: 'publishAt must be a future time.',
	invalidCategoryId: 'Use a valid YouTube category id, e.g. 22 (People & Blogs) or 27 (Education).',
};
const THUMBNAIL_HINTS = {
	forbidden:
		'This channel may not be allowed custom thumbnails yet. Verify it at youtube.com/verify; until then YouTube picks a frame.',
	videoNotFound: 'The video may still be processing. Try again in a few minutes.',
	invalidImage: 'Use a JPEG or PNG under 2 MB (1080x1920 works for Shorts).',
};
const COMMENT_HINTS = {
	commentsDisabled: 'Comments are turned off for this video (made-for-kids videos never allow comments).',
	videoNotFound: 'The video may still be processing, or is private or scheduled. Comment after it goes public.',
	processingFailure: 'YouTube could not process the comment. Try again in a few minutes.',
};

// ---------------------------------------------------------------------------------------------------------------
// Secret store (swappable for tests via _internal.setStore so they never touch the real encrypted store).

const secretStore = {get: getSecret, set: setSecret, update: updateSecret, delete: deleteSecret};
let store = secretStore;

const setStore = (next) => {
	const previous = store;
	store = next || secretStore;
	refreshing.clear();
	return previous;
};

const readClient = () => {
	const client = store.get(CLIENT_KEY);
	if (!client?.client_id || !client?.client_secret) throw new Error(MSG.notConfigured);
	return client;
};

// ---------------------------------------------------------------------------------------------------------------
// Small helpers.

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const toNumber = (v) => {
	const n = Number(v);
	return Number.isFinite(n) ? n : 0;
};
const splitScopes = (scope) => (typeof scope === 'string' ? scope.split(/\s+/).filter(Boolean) : []);

const readJson = async (res) => {
	try {
		const text = await res.text();
		return text ? JSON.parse(text) : null;
	} catch {
		return null;
	}
};

const drain = async (res) => {
	try {
		await res.body?.cancel();
	} catch {
		// Nothing to do: the body is already gone.
	}
};

const makeProgress = (fn) => {
	let last = -1;
	return (fraction) => {
		if (typeof fn !== 'function') return;
		const f = Math.max(0, Math.min(1, fraction));
		if (f === last) return;
		last = f;
		try {
			fn(f);
		} catch {
			// A broken progress callback must not break the upload.
		}
	};
};

const dryLog = (action, payload) => {
	console.log(`[youtube dry-run] ${action} (not sent): ${JSON.stringify(payload)}`);
};

const fakeId = () => `dry_${crypto.randomBytes(6).toString('base64url')}`;

const requireVideoId = (videoId) => {
	const id = String(videoId ?? '').trim();
	if (!/^[\w-]+$/.test(id)) throw new Error(`Invalid YouTube video id: ${videoId}`);
	return id;
};

const statFile = async (file, what) => {
	if (!file || typeof file !== 'string') throw new Error(`No ${what} file given`);
	let stat;
	try {
		stat = await fs.promises.stat(file);
	} catch (err) {
		throw new Error(`Cannot read the ${what} file ${file}: ${err.code || err.message}`);
	}
	if (!stat.isFile()) throw new Error(`The ${what} path is not a file: ${file}`);
	if (!stat.size) throw new Error(`The ${what} file is empty: ${file}`);
	return stat;
};

/** Exponential backoff with jitter: ~1 s, 2 s, 4 s ... capped at 32 s. Honours a numeric Retry-After (capped at 60 s). */
const backoffMs = (attempt, retryAfter) => {
	const base = Math.min(1000 * 2 ** Math.max(0, attempt - 1), 32000) + Math.floor(Math.random() * 1000);
	const after = Number(retryAfter);
	return Number.isFinite(after) && after > 0 ? Math.min(Math.max(base, after * 1000), 60000) : base;
};

// ---------------------------------------------------------------------------------------------------------------
// HTTP plumbing.

const apiError = async (res, label, hints = {}) => {
	const body = await readJson(res);
	const err = body?.error;
	const message =
		(isObject(err) ? err.message : '') ||
		body?.error_description ||
		(typeof err === 'string' ? err : '') ||
		res.statusText ||
		'';
	const reason = isObject(err) ? err.errors?.[0]?.reason || err.status : typeof err === 'string' ? err : undefined;
	const hint = (reason && (hints[reason] || HINTS[reason])) || '';
	const e = new Error(
		`${label} failed (HTTP ${res.status}${reason ? `, ${reason}` : ''})${message ? `: ${message}` : ''}${hint ? ` — ${hint}` : ''}`,
	);
	e.status = res.status;
	e.reason = reason;
	e.apiMessage = message;
	return e;
};

const send = async (url, init, label, timeoutMs = API_TIMEOUT_MS) => {
	try {
		return await fetch(url, {...init, signal: AbortSignal.timeout(timeoutMs)});
	} catch (err) {
		const e = new Error(`Could not reach Google (${label}): ${err.cause?.code || err.cause?.message || err.message}`);
		e.network = true;
		throw e;
	}
};

const sendWithRetry = async (url, init, label, {retries = 0, sleep = defaultSleep, timeoutMs} = {}) => {
	for (let attempt = 0; ; attempt++) {
		let res;
		try {
			res = await send(url, init, label, timeoutMs);
		} catch (err) {
			if (attempt >= retries) throw err;
			await sleep(backoffMs(attempt + 1));
			continue;
		}
		if (TRANSIENT.has(res.status) && attempt < retries) {
			const retryAfter = res.headers.get('retry-after');
			await drain(res);
			await sleep(backoffMs(attempt + 1, retryAfter));
			continue;
		}
		return res;
	}
};

// Sends an authorised request. On a 401 it asks for a fresh token once and tries again.
const authedFetch = async (label, url, {method = 'GET', headers = {}, json, body, retries = 0, timeoutMs} = {}, deps = {}) => {
	const getToken = deps.getToken || accessToken;
	for (let attempt = 0; ; attempt++) {
		const token = await getToken(attempt ? {force: true} : {});
		const init = {method, headers: {...headers, Authorization: `Bearer ${token}`}};
		if (json !== undefined) {
			init.headers['Content-Type'] = 'application/json; charset=UTF-8';
			init.body = JSON.stringify(json);
		} else if (body !== undefined) {
			init.body = body;
		}
		const res = await sendWithRetry(url, init, label, {retries, sleep: deps.sleep, timeoutMs});
		if (res.status === 401 && attempt === 0) {
			await drain(res);
			continue;
		}
		return res;
	}
};

const callApi = async (label, url, opts = {}, deps = {}) => {
	const method = opts.method || 'GET';
	const res = await authedFetch(label, url, {retries: method === 'GET' ? API_RETRIES : 0, ...opts}, deps);
	if (!res.ok) throw await apiError(res, label, opts.hints);
	return readJson(res);
};

// ---------------------------------------------------------------------------------------------------------------
// OAuth.

const pending = new Map(); // state -> {verifier, redirectUri, expires}
const refreshing = new Map(); // brand -> in-flight refresh

const createPkce = () => {
	const verifier = crypto.randomBytes(32).toString('base64url');
	const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
	return {verifier, challenge};
};

const prunePending = (now = Date.now()) => {
	for (const [state, entry] of pending) if (entry.expires <= now) pending.delete(state);
	while (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value);
};

const checkRedirectUri = (redirectUri) => {
	let url;
	try {
		url = new URL(redirectUri);
	} catch {
		url = null;
	}
	if (!url || !/^https?:$/.test(url.protocol)) {
		throw new Error(
			`redirectUri must be an absolute http(s) URL like http://127.0.0.1:PORT/oauth/youtube/callback (got ${redirectUri})`,
		);
	}
	return String(redirectUri);
};

/**
 * Saves the OAuth client. Accepts the JSON downloaded from Google Cloud > APIs & Services > Credentials
 * ({installed: {...}} for a "Desktop app" client, {web: {...}} for a "Web application" client), a plain
 * {client_id, client_secret}, or the same as a JSON string. Switching to a different client_id deletes the saved
 * login, because refresh tokens belong to the client that issued them.
 * @returns {{clientId: string, type: 'installed'|'web', warning?: string}}
 */
export const setClient = (clientSecretJson) => {
	let json = clientSecretJson;
	if (typeof json === 'string') {
		try {
			json = JSON.parse(json);
		} catch {
			throw new Error(
				'The OAuth client file is not valid JSON — download it again from Google Cloud > APIs & Services > Credentials',
			);
		}
	}
	if (!isObject(json)) throw new Error('Expected the OAuth client JSON downloaded from Google Cloud');
	const type = isObject(json.web) && !isObject(json.installed) ? 'web' : 'installed';
	const c = json.installed || json.web || json;
	const clientId = typeof c.client_id === 'string' ? c.client_id.trim() : '';
	const clientSecret = typeof c.client_secret === 'string' ? c.client_secret.trim() : '';
	if (!/^[\w.-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
		throw new Error('client_id is missing or invalid — it should end with .apps.googleusercontent.com');
	}
	if (!clientSecret || /\s/.test(clientSecret)) {
		throw new Error('client_secret is missing or invalid — download the client JSON again (Desktop app clients include one)');
	}
	let previous = null;
	try {
		previous = store.get(CLIENT_KEY);
	} catch {
		previous = null;
	}
	store.set(CLIENT_KEY, {client_id: clientId, client_secret: clientSecret});
	if (previous?.client_id && previous.client_id !== clientId) {
		try {
			store.delete(tokenKey());
		} catch {
			// The old login is useless with the new client either way.
		}
		pending.clear();
		refreshing.clear();
	}
	const result = {clientId, type};
	if (type === 'web') {
		result.warning =
			'This is a "Web application" client: add the exact callback URL (http://127.0.0.1:PORT/oauth/youtube/callback) ' +
			'to its Authorized redirect URIs, or create a "Desktop app" client instead (recommended).';
	}
	return result;
};

/**
 * Builds the Google consent URL (authorization code flow with PKCE S256 and a random state).
 * The verifier and state are kept in memory for 10 minutes; handleCallback uses them once.
 * @param {{redirectUri: string}} options e.g. http://127.0.0.1:5178/oauth/youtube/callback
 * @returns {string}
 */
export const authUrl = ({redirectUri} = {}) => {
	const client = readClient();
	const redirect = checkRedirectUri(redirectUri);
	const {verifier, challenge} = createPkce();
	const state = crypto.randomBytes(24).toString('base64url');
	prunePending();
	pending.set(state, {verifier, redirectUri: redirect, expires: Date.now() + STATE_TTL_MS, account: currentAccount()});
	const params = new URLSearchParams({
		client_id: client.client_id,
		redirect_uri: redirect,
		response_type: 'code',
		scope: SCOPES.join(' '),
		access_type: 'offline',
		prompt: 'consent',
		include_granted_scopes: 'true',
		state,
		code_challenge: challenge,
		code_challenge_method: 'S256',
	});
	return `${AUTH_URL}?${params}`;
};

const fetchChannel = async (token) => {
	const data = await callApi('YouTube channel lookup', `${API}/channels?part=snippet&mine=true`, {}, {getToken: async () => token});
	const item = data?.items?.[0];
	if (!item?.id) throw new Error(`${HINTS.youtubeSignupRequired} (Signed in, but no channel was found.)`);
	const thumbs = item.snippet?.thumbnails || {};
	return {
		id: item.id,
		title: item.snippet?.title || '',
		thumbnail: thumbs.default?.url || thumbs.medium?.url || thumbs.high?.url || null,
	};
};

/**
 * Finishes sign-in: called by GET /oauth/youtube/callback with its query string.
 * Exchanges the code (with the PKCE verifier), looks up the channel, and saves tokens plus channel together.
 * @param {{code?: string, state?: string, error?: string}} query
 * @param {{redirectUri?: string}} [options] the same redirectUri given to authUrl (the remembered one wins)
 * @returns {Promise<{channel: {id: string, title: string, thumbnail: string|null}, scopes: string[], missingScopes: string[]}>}
 */
/** The callback finishes in the brand that started the sign-in (remembered with the state). */
export const handleCallback = (query = {}, options = {}) => {
	const entry = query.state ? pending.get(query.state) : undefined;
	const brand = entry?.account || currentAccount();
	return withAccount(brand, async () => ({...(await finishCallback(query, options)), brand}));
};

const finishCallback = async ({code, state, error} = {}, {redirectUri} = {}) => {
	const entry = state ? pending.get(state) : undefined;
	if (state) pending.delete(state);
	if (error) {
		throw new Error(
			error === 'access_denied' ? 'Google sign-in was cancelled — nothing was connected' : `Google sign-in failed: ${error}`,
		);
	}
	if (!entry || entry.expires <= Date.now()) {
		throw new Error('This sign-in link is invalid or expired (links last 10 minutes and work once) — click Connect again');
	}
	if (!code) throw new Error('Google did not return an authorization code — click Connect again');
	const client = readClient();
	const res = await send(
		TOKEN_URL,
		{
			method: 'POST',
			headers: {'Content-Type': 'application/x-www-form-urlencoded'},
			body: new URLSearchParams({
				code,
				client_id: client.client_id,
				client_secret: client.client_secret,
				redirect_uri: entry.redirectUri || redirectUri,
				grant_type: 'authorization_code',
				code_verifier: entry.verifier,
			}),
		},
		'Google sign-in',
	);
	if (!res.ok) throw await apiError(res, 'Google sign-in (token exchange)');
	const data = await readJson(res);
	if (!data?.access_token) throw new Error('Google sign-in returned no access token — click Connect again');

	const channel = await fetchChannel(data.access_token);
	let previous = null;
	try {
		previous = store.get(tokenKey());
	} catch {
		previous = null;
	}
	const scope = data.scope || SCOPES.join(' ');
	store.set(tokenKey(), {
		access_token: data.access_token,
		refresh_token: data.refresh_token || previous?.refresh_token,
		expiry_date: Date.now() + toNumber(data.expires_in || 3600) * 1000,
		scope,
		obtained_at: Date.now(),
		channel,
	});
	refreshing.delete(currentAccount());
	const scopes = splitScopes(scope);
	return {channel, scopes, missingScopes: SCOPES.filter((s) => !scopes.includes(s))};
};

/**
 * Connection summary for the Accounts page. Never throws.
 * @returns {Promise<{configured: boolean, connected: boolean, channel: object|null, scopes: string[],
 *   missingScopes: string[], expiresAt: string|null, connectedAt: string|null, dryRun: boolean, error?: string}>}
 *   expiresAt is when the current access token expires; it is refreshed automatically while connected.
 */
export const status = async () => {
	const out = {
		configured: false,
		connected: false,
		channel: null,
		scopes: [],
		missingScopes: [],
		expiresAt: null,
		connectedAt: null,
		dryRun: DRY_RUN,
	};
	try {
		const client = store.get(CLIENT_KEY);
		out.configured = Boolean(client?.client_id && client?.client_secret);
		const token = store.get(tokenKey());
		if (token) {
			const usable = Boolean(token.refresh_token || (token.access_token && token.expiry_date > Date.now()));
			out.connected = out.configured && usable;
			out.channel = token.channel || null;
			out.scopes = splitScopes(token.scope);
			out.missingScopes = SCOPES.filter((s) => !out.scopes.includes(s));
			out.expiresAt = token.expiry_date ? new Date(token.expiry_date).toISOString() : null;
			out.connectedAt = token.obtained_at ? new Date(token.obtained_at).toISOString() : null;
		}
	} catch (err) {
		out.error = `Could not read the saved YouTube login: ${err.message}`;
	}
	return out;
};

/**
 * Signs out: revokes the token at Google (best effort) and deletes the saved login. The client stays configured.
 * @returns {Promise<{revoked: boolean}>}
 */
export const disconnect = async () => {
	let token = null;
	try {
		token = store.get(tokenKey());
	} catch {
		token = null;
	}
	let revoked = false;
	const value = token?.refresh_token || token?.access_token;
	if (value) {
		try {
			const res = await fetch(`${REVOKE_URL}?token=${encodeURIComponent(value)}`, {
				method: 'POST',
				headers: {'Content-Type': 'application/x-www-form-urlencoded'},
				signal: AbortSignal.timeout(10000),
			});
			revoked = res.ok;
			await drain(res);
		} catch {
			revoked = false;
		}
	}
	store.delete(tokenKey());
	refreshing.delete(currentAccount());
	return {revoked};
};

const refresh = async (token) => {
	if (!token.refresh_token) {
		store.delete(tokenKey());
		throw new Error(MSG.expired);
	}
	const client = readClient();
	const res = await send(
		TOKEN_URL,
		{
			method: 'POST',
			headers: {'Content-Type': 'application/x-www-form-urlencoded'},
			body: new URLSearchParams({
				client_id: client.client_id,
				client_secret: client.client_secret,
				refresh_token: token.refresh_token,
				grant_type: 'refresh_token',
			}),
		},
		'YouTube login refresh',
	);
	if (!res.ok) {
		const err = await apiError(res, 'YouTube login refresh');
		if (err.reason === 'invalid_grant') {
			store.delete(tokenKey());
			throw new Error(MSG.expired);
		}
		if (err.reason === 'invalid_client' || err.reason === 'unauthorized_client') {
			throw new Error(
				`Google rejected the OAuth client (${err.reason}) — re-add the client JSON in Accounts and reconnect. ${err.apiMessage || ''}`.trim(),
			);
		}
		throw err;
	}
	const data = await readJson(res);
	if (!data?.access_token) throw new Error('YouTube login refresh returned no access token');
	store.update(tokenKey(), {
		access_token: data.access_token,
		expiry_date: Date.now() + toNumber(data.expires_in || 3600) * 1000,
		scope: data.scope || token.scope,
		refresh_token: data.refresh_token || token.refresh_token,
	});
	return data.access_token;
};

/**
 * Internal: returns a valid access token, refreshing it when it expires within 2 minutes (or when force is set).
 * Concurrent callers share one refresh.
 */
const accessToken = async ({force = false} = {}) => {
	const token = store.get(tokenKey());
	if (!token) throw new Error(MSG.notConnected);
	if (!force && token.access_token && toNumber(token.expiry_date) - Date.now() > REFRESH_MARGIN_MS) return token.access_token;
	const brand = currentAccount();
	if (!refreshing.has(brand)) {
		refreshing.set(brand, refresh(token).finally(() => {
			refreshing.delete(brand);
		}));
	}
	return refreshing.get(brand);
};

// ---------------------------------------------------------------------------------------------------------------
// Upload metadata.

const stripAngles = (s) => String(s ?? '').replace(/[<>]/g, '');

// Cuts to at most max UTF-16 units without splitting a surrogate pair (so it is also at most max code points).
const truncateChars = (s, max) => {
	if (s.length <= max) return s;
	let out = '';
	for (const ch of s) {
		if (out.length + ch.length > max) break;
		out += ch;
	}
	return out;
};

const truncateBytes = (s, maxBytes) => {
	if (Buffer.byteLength(s) <= maxBytes) return s;
	let out = '';
	let bytes = 0;
	for (const ch of s) {
		const b = Buffer.byteLength(ch);
		if (bytes + b > maxBytes) break;
		out += ch;
		bytes += b;
	}
	return out;
};

// YouTube limits all tags together to 500 characters; a tag containing a space counts 2 extra (for quotes),
// and each separating comma counts 1.
const cleanTags = (tags) => {
	const list = Array.isArray(tags) ? tags : typeof tags === 'string' ? tags.split(',') : [];
	const out = [];
	const seen = new Set();
	let total = 0;
	for (const raw of list) {
		const tag = stripAngles(raw)
			.replace(/[,"]/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.replace(/^#+/, '')
			.trim();
		if (!tag) continue;
		const key = tag.toLowerCase();
		if (seen.has(key)) continue;
		const cost = tag.length + (tag.includes(' ') ? 2 : 0) + (out.length ? 1 : 0);
		if (total + cost > TAGS_MAX) continue;
		seen.add(key);
		out.push(tag);
		total += cost;
	}
	return out;
};

const cleanLanguage = (value, field) => {
	if (value === undefined || value === null || value === '') return undefined;
	const lang = String(value).trim();
	if (!/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{1,8})*$/.test(lang)) {
		throw new Error(`Invalid ${field}: ${value} (use a language code like "en", "en-IN" or "hi")`);
	}
	return lang;
};

/**
 * Builds the videos.insert body. Strips '<' and '>', cuts the title to 100 characters and the description to
 * 5000 characters and 5000 UTF-8 bytes (YouTube's real limit is bytes, which matters for Hindi).
 * publishAt forces privacyStatus 'private' and must be at least a minute in the future.
 */
const buildUploadMetadata = (
	{
		title,
		description = '',
		tags = [],
		categoryId = '22',
		privacyStatus = 'public',
		publishAt = null,
		madeForKids = false,
		containsSyntheticMedia = false,
		defaultLanguage,
		defaultAudioLanguage,
	} = {},
	now = Date.now(),
) => {
	const cleanTitle = truncateChars(stripAngles(title).replace(/\s+/g, ' ').trim(), TITLE_MAX).trim();
	if (!cleanTitle) throw new Error('A title is required to upload to YouTube');
	const cleanDescription = truncateBytes(truncateChars(stripAngles(description).trim(), DESCRIPTION_MAX), DESCRIPTION_MAX).trimEnd();
	const category = String(categoryId ?? '22').trim();
	if (!/^\d+$/.test(category)) throw new Error(`Invalid YouTube categoryId: ${categoryId}`);
	let privacy = privacyStatus ?? 'public';
	if (!PRIVACY.includes(privacy)) {
		throw new Error(`privacyStatus must be public, private or unlisted (got ${privacyStatus})`);
	}
	let when = null;
	if (publishAt) {
		const date = publishAt instanceof Date ? publishAt : new Date(publishAt);
		if (Number.isNaN(date.getTime())) throw new Error(`publishAt is not a valid date: ${publishAt}`);
		if (date.getTime() < now + PUBLISH_MIN_LEAD_MS) {
			throw new Error(`publishAt must be at least a minute in the future (got ${date.toISOString()})`);
		}
		when = date.toISOString();
		privacy = 'private';
	}
	const snippet = {title: cleanTitle, description: cleanDescription, tags: cleanTags(tags), categoryId: category};
	const language = cleanLanguage(defaultLanguage, 'defaultLanguage');
	if (language) snippet.defaultLanguage = language;
	const audioLanguage = cleanLanguage(defaultAudioLanguage, 'defaultAudioLanguage');
	if (audioLanguage) snippet.defaultAudioLanguage = audioLanguage;
	const status = {
		privacyStatus: privacy,
		selfDeclaredMadeForKids: Boolean(madeForKids),
		containsSyntheticMedia: Boolean(containsSyntheticMedia),
	};
	if (when) status.publishAt = when;
	return {snippet, status};
};

// ---------------------------------------------------------------------------------------------------------------
// Resumable upload.

/** Range header of a 308 ("bytes=0-N") -> next byte offset to send (N + 1). No header means nothing stored yet: 0. */
const parseRange = (header) => {
	if (header === null || header === undefined || String(header).trim() === '') return 0;
	const m = /^(?:bytes=)?\s*(\d+)-(\d+)$/i.exec(String(header).trim());
	if (!m) throw new Error(`Unexpected Range header from YouTube: ${header}`);
	return Number(m[2]) + 1;
};

const checkChunkSize = (chunkSize) => {
	if (!Number.isInteger(chunkSize) || chunkSize <= 0 || chunkSize % CHUNK_UNIT) {
		throw new Error(`Upload chunk size must be a positive multiple of 256 KiB (got ${chunkSize})`);
	}
};

/** The chunk starting at offset: {start, end (inclusive), length}. */
const chunkAt = (offset, size, chunkSize = CHUNK_SIZE) => {
	checkChunkSize(chunkSize);
	if (!(offset >= 0 && offset < size)) throw new RangeError(`Chunk offset ${offset} is outside a ${size}-byte file`);
	const end = Math.min(offset + chunkSize, size) - 1;
	return {start: offset, end, length: end - offset + 1};
};

/** All chunks of a file sent without interruption. */
const planChunks = (size, chunkSize = CHUNK_SIZE) => {
	const out = [];
	for (let offset = 0; offset < size; ) {
		const chunk = chunkAt(offset, size, chunkSize);
		out.push(chunk);
		offset = chunk.end + 1;
	}
	return out;
};

const readExactly = async (fh, buffer, position) => {
	let done = 0;
	while (done < buffer.length) {
		const {bytesRead} = await fh.read(buffer, done, buffer.length - done, position + done);
		if (!bytesRead) throw new Error('The video file got shorter while uploading — re-render it and try again');
		done += bytesRead;
	}
};

const startUpload = async (meta, size, deps) => {
	const label = 'YouTube upload (start)';
	const res = await authedFetch(
		label,
		`${UPLOAD_API}/videos?uploadType=resumable&part=snippet,status`,
		{
			method: 'POST',
			json: meta,
			headers: {'X-Upload-Content-Length': String(size), 'X-Upload-Content-Type': 'video/mp4'},
			retries: MAX_RETRIES,
		},
		deps,
	);
	if (!res.ok) throw await apiError(res, label, UPLOAD_HINTS);
	const location = res.headers.get('location');
	await drain(res);
	if (!location) throw new Error('YouTube did not return an upload session URL — try again');
	return location;
};

const sendFile = async (sessionUri, file, size, {getToken, sleep, chunkSize, progress}) => {
	const fh = await fs.promises.open(file, 'r');
	let offset = 0;
	let failures = 0;
	let checkStatus = false;
	let forceToken = false;
	let authRetried = false;
	const fail = async (why, retryAfter) => {
		failures += 1;
		if (failures > MAX_RETRIES) throw new Error(`YouTube upload failed after ${MAX_RETRIES} retries (last error: ${why})`);
		await sleep(backoffMs(failures, retryAfter));
	};
	try {
		for (;;) {
			if (offset >= size) checkStatus = true;
			const token = await getToken(forceToken ? {force: true} : {});
			forceToken = false;
			const headers = {Authorization: `Bearer ${token}`};
			const init = {method: 'PUT', headers, redirect: 'manual'};
			if (checkStatus) {
				headers['Content-Range'] = `bytes */${size}`;
			} else {
				const {start, end, length} = chunkAt(offset, size, chunkSize);
				const body = Buffer.allocUnsafe(length);
				await readExactly(fh, body, start);
				headers['Content-Type'] = 'video/mp4';
				headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
				init.body = body;
			}
			const wasStatus = checkStatus;
			let res;
			try {
				res = await send(sessionUri, init, 'YouTube upload', wasStatus ? API_TIMEOUT_MS : CHUNK_TIMEOUT_MS);
			} catch (err) {
				await fail(err.message);
				checkStatus = true;
				continue;
			}
			if (res.status === 200 || res.status === 201) {
				const video = await readJson(res);
				if (!video?.id) throw new Error('YouTube accepted the upload but returned no video id');
				progress(1);
				return video;
			}
			if (res.status === 308) {
				const next = parseRange(res.headers.get('range'));
				await drain(res);
				if (next > size) throw new Error(`YouTube reports ${next} bytes stored for a ${size}-byte file`);
				const advanced = next > offset;
				offset = next;
				checkStatus = false;
				if (advanced) {
					failures = 0;
					authRetried = false;
				} else if (!wasStatus || offset >= size) {
					await fail('YouTube stored none of the last chunk');
				}
				progress(offset / size);
				continue;
			}
			if (res.status === 401 && !authRetried) {
				await drain(res);
				authRetried = true;
				forceToken = true;
				checkStatus = true;
				continue;
			}
			if (res.status === 404 || res.status === 410) {
				await drain(res);
				throw new Error('The YouTube upload session expired or was cancelled — start the upload again');
			}
			if (TRANSIENT.has(res.status)) {
				const retryAfter = res.headers.get('retry-after');
				await drain(res);
				await fail(`HTTP ${res.status}`, retryAfter);
				checkStatus = true;
				continue;
			}
			throw await apiError(res, 'YouTube upload', UPLOAD_HINTS);
		}
	} finally {
		await fh.close();
	}
};

/**
 * Uploads an MP4 with the resumable protocol: 8 MiB chunks read from disk one at a time, up to 5 consecutive
 * retries with exponential backoff on 5xx/network errors, resuming from what YouTube reports it stored.
 * Shorts are detected by YouTube (vertical, up to 3 minutes); there is no flag for them.
 * @param {{file: string, title: string, description?: string, tags?: string[], categoryId?: string,
 *   privacyStatus?: 'public'|'private'|'unlisted', publishAt?: string|Date|null, madeForKids?: boolean,
 *   containsSyntheticMedia?: boolean, defaultLanguage?: string, defaultAudioLanguage?: string,
 *   onProgress?: (fraction: number) => void}} options publishAt: ISO time (no offset = local time); forces 'private'
 *   until then.
 * @param {{getToken?: (opts?: {force?: boolean}) => Promise<string>, sleep?: (ms: number) => Promise<void>,
 *   chunkSize?: number}} [deps] for tests; chunkSize must be a multiple of 256 KiB
 * @returns {Promise<{videoId: string, url: string, privacyStatus: string, publishAt: string|null,
 *   uploadStatus: string|null, dryRun?: true}>}
 */
export const upload = async (options = {}, deps = {}) => {
	const {file, onProgress} = options;
	const meta = buildUploadMetadata(options);
	const chunkSize = deps.chunkSize ?? CHUNK_SIZE;
	checkChunkSize(chunkSize);
	const {size} = await statFile(file, 'video');
	const progress = makeProgress(onProgress);
	if (DRY_RUN) {
		dryLog('upload', {file: path.basename(file), bytes: size, ...meta});
		progress(1);
		const videoId = fakeId();
		return {
			videoId,
			url: SHORTS_URL + videoId,
			privacyStatus: meta.status.privacyStatus,
			publishAt: meta.status.publishAt || null,
			uploadStatus: 'uploaded',
			dryRun: true,
		};
	}
	progress(0);
	const sessionUri = await startUpload(meta, size, deps);
	const video = await sendFile(sessionUri, file, size, {
		getToken: deps.getToken || accessToken,
		sleep: deps.sleep || defaultSleep,
		chunkSize,
		progress,
	});
	return {
		videoId: video.id,
		url: SHORTS_URL + video.id,
		privacyStatus: video.status?.privacyStatus || meta.status.privacyStatus,
		publishAt: video.status?.publishAt || meta.status.publishAt || null,
		uploadStatus: video.status?.uploadStatus ?? null,
	};
};

// ---------------------------------------------------------------------------------------------------------------
// Thumbnails and comments.

/**
 * Sets a custom thumbnail (JPEG, or PNG by extension, at most 2 MB). Works for Shorts once the video has processed.
 * May fail with 403 if the channel is not eligible for custom thumbnails (unverified channel); treat it as optional.
 * @returns {Promise<{url: string|null, dryRun?: true}>}
 */
export const setThumbnail = async (videoId, jpegPath, deps = {}) => {
	const id = requireVideoId(videoId);
	const stat = await statFile(jpegPath, 'thumbnail');
	if (stat.size > THUMBNAIL_MAX_BYTES) {
		throw new Error(`The thumbnail is ${(stat.size / 1048576).toFixed(1)} MB; YouTube allows at most 2 MB`);
	}
	const type = /\.png$/i.test(jpegPath) ? 'image/png' : 'image/jpeg';
	if (DRY_RUN) {
		dryLog('setThumbnail', {videoId: id, file: path.basename(jpegPath), bytes: stat.size, type});
		return {url: null, dryRun: true};
	}
	const body = await fs.promises.readFile(jpegPath);
	const data = await callApi(
		'YouTube thumbnail',
		`${UPLOAD_API}/thumbnails/set?videoId=${encodeURIComponent(id)}&uploadType=media`,
		{method: 'POST', body, headers: {'Content-Type': type}, retries: API_RETRIES, hints: THUMBNAIL_HINTS},
		deps,
	);
	const t = data?.items?.[0] || {};
	return {url: t.maxres?.url || t.high?.url || t.medium?.url || t.default?.url || null};
};

/**
 * Posts a top-level comment as the channel owner. Costs 50 quota units.
 * The YouTube Data API cannot pin comments: pin it by hand in YouTube Studio if it should stay on top.
 * Fails on made-for-kids videos (comments are always off) and may fail while a video is private or scheduled.
 * @returns {Promise<{commentId: string, threadId?: string, dryRun?: true}>}
 */
export const postComment = async (videoId, text, deps = {}) => {
	const id = requireVideoId(videoId);
	const body = String(text ?? '').trim();
	if (!body) throw new Error('The comment text is empty');
	if (body.length > COMMENT_MAX) {
		throw new Error(`The comment is too long (${body.length} characters; YouTube allows ${COMMENT_MAX})`);
	}
	const payload = {snippet: {videoId: id, topLevelComment: {snippet: {textOriginal: body}}}};
	if (DRY_RUN) {
		dryLog('postComment', payload);
		return {commentId: fakeId(), dryRun: true};
	}
	const data = await callApi(
		'YouTube comment',
		`${API}/commentThreads?part=snippet`,
		{method: 'POST', json: payload, hints: COMMENT_HINTS},
		deps,
	);
	return {commentId: data?.snippet?.topLevelComment?.id || data?.id, threadId: data?.id};
};

// ---------------------------------------------------------------------------------------------------------------
// Stats and analytics.

const MISSING_STATS = {views: 0, likes: 0, comments: 0, privacyStatus: null, publishAt: null, uploadStatus: null, missing: true};

const mapVideoStats = (item) => {
	const s = item?.statistics || {};
	const st = item?.status || {};
	const out = {
		views: toNumber(s.viewCount),
		likes: toNumber(s.likeCount),
		comments: toNumber(s.commentCount),
		privacyStatus: st.privacyStatus ?? null,
		publishAt: st.publishAt ?? null,
		uploadStatus: st.uploadStatus ?? null,
	};
	if (st.failureReason) out.failureReason = st.failureReason;
	if (st.rejectionReason) out.rejectionReason = st.rejectionReason;
	return out;
};

// Deterministic PRNG (mulberry32) seeded from a string, for dry-run numbers.
const seededRandom = (seed) => {
	let a = crypto.createHash('sha256').update(String(seed)).digest().readUInt32LE(0);
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const round = (n, digits = 4) => Number(n.toFixed(digits));

const fakeStats = (id) => {
	const r = seededRandom(`stats:${id}`);
	const views = Math.floor(150 + r() ** 2 * 60000);
	return {
		views,
		likes: Math.floor(views * (0.02 + r() * 0.05)),
		comments: Math.floor(views * r() * 0.004),
		privacyStatus: 'public',
		publishAt: null,
		uploadStatus: 'processed',
	};
};

const fakeAnalytics = (id) => {
	const base = fakeStats(id);
	const r = seededRandom(`analytics:${id}`);
	const averageViewDuration = Math.round(8 + r() * 30);
	const retention = [];
	const decay = 0.6 + r() * 1.2;
	for (let i = 1; i <= 100; i++) {
		const t = i / 100;
		retention.push({
			t: round(t, 2),
			watchRatio: round(Math.max(0.05, (1.02 + r() * 0.05) * Math.exp(-decay * t))),
			relativePerformance: round(Math.min(1, Math.max(0, 0.35 + r() * 0.4 - t * 0.1))),
		});
	}
	return {
		views: base.views,
		engagedViews: Math.floor(base.views * (0.55 + r() * 0.3)),
		estimatedMinutesWatched: Math.round((base.views * averageViewDuration) / 60),
		averageViewDuration,
		averageViewPercentage: round(40 + r() * 70, 1),
		likes: base.likes,
		shares: Math.floor(base.views * r() * 0.01),
		comments: base.comments,
		subscribersGained: Math.floor(base.views * r() * 0.004),
		retention,
	};
};

/**
 * Public counters plus status for many videos (1 quota unit per 50 ids). Ids YouTube does not return
 * (deleted, or not yours and private) come back with missing: true.
 * @param {string[]} videoIds
 * @returns {Promise<Record<string, {views: number, likes: number, comments: number, privacyStatus: string|null,
 *   publishAt: string|null, uploadStatus: string|null, failureReason?: string, rejectionReason?: string, missing?: true}>>}
 */
export const fetchStats = async (videoIds, deps = {}) => {
	const list = Array.isArray(videoIds) ? videoIds : [videoIds];
	const ids = [...new Set(list.map((id) => String(id ?? '').trim()).filter(Boolean))];
	const out = {};
	if (!ids.length) return out;
	if (DRY_RUN) {
		for (const id of ids) out[id] = fakeStats(id);
		return out;
	}
	for (let i = 0; i < ids.length; i += STATS_BATCH) {
		const batch = ids.slice(i, i + STATS_BATCH);
		const url = `${API}/videos?part=statistics,status&id=${batch.map(encodeURIComponent).join(',')}`;
		const data = await callApi('YouTube stats', url, {}, deps);
		const found = new Map((data?.items || []).map((item) => [item.id, item]));
		for (const id of batch) out[id] = found.has(id) ? mapVideoStats(found.get(id)) : {...MISSING_STATS};
	}
	return out;
};

/** Analytics report -> array of row objects keyed by column name (never by position). */
const mapReportRows = (report) => {
	const names = (report?.columnHeaders || []).map((h) => h.name);
	return (report?.rows || []).map((row) => Object.fromEntries(names.map((name, i) => [name, row[i]])));
};

const rejectedMetric = (message, metrics) => {
	if (!/unknown identifier|not supported|invalid metric/i.test(message || '')) return null;
	const optional = metrics.filter((m) => OPTIONAL_METRICS.has(m));
	return optional.find((m) => message.includes(m)) || optional[0] || null;
};

const runReport = async (params, metrics, deps) => {
	let list = [...metrics];
	const dropped = [];
	for (;;) {
		const url = `${ANALYTICS_URL}?${new URLSearchParams({...params, metrics: list.join(',')})}`;
		try {
			const report = await callApi('YouTube Analytics', url, {}, deps);
			return {rows: mapReportRows(report), dropped};
		} catch (err) {
			const drop = err.status === 400 ? rejectedMetric(err.apiMessage || err.message, list) : null;
			if (!drop) throw err;
			list = list.filter((m) => m !== drop);
			dropped.push(drop);
		}
	}
};

const toReportDate = (value, field) => {
	if (value === undefined || value === null || value === '') return null;
	if (value instanceof Date) {
		if (Number.isNaN(value.getTime())) throw new Error(`${field} is not a valid date`);
		return value.toISOString().slice(0, 10);
	}
	const s = String(value).trim();
	if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error(`${field} must look like YYYY-MM-DD (got ${value})`);
	return s;
};

// Analytics dates are Pacific-time days.
const todayPacific = () => {
	try {
		return new Intl.DateTimeFormat('en-CA', {
			timeZone: 'America/Los_Angeles',
			year: 'numeric',
			month: '2-digit',
			day: '2-digit',
		}).format(new Date());
	} catch {
		return new Date().toISOString().slice(0, 10);
	}
};

/**
 * Per-video analytics from the YouTube Analytics API, plus the audience-retention curve.
 * Data lags 48-72 hours; with no rows yet, every number is 0 and retention is empty.
 * A metric the API rejects as unknown (engagedViews, relativeRetentionPerformance) is dropped and returned as null.
 * A retention failure does not fail the call: retention is [] and retentionError says why.
 * @param {string} videoId
 * @param {{startDate?: string|Date, endDate?: string|Date}} [range] YYYY-MM-DD; defaults to the video's whole history
 *   (2005-02-14 to today, Pacific time)
 * @returns {Promise<{views: number, engagedViews: number|null, estimatedMinutesWatched: number,
 *   averageViewDuration: number, averageViewPercentage: number, likes: number, shares: number, comments: number,
 *   subscribersGained: number, retention: {t: number, watchRatio: number, relativePerformance: number|null}[],
 *   startDate: string, endDate: string, retentionError?: string}>}
 */
export const fetchAnalytics = async (videoId, {startDate, endDate} = {}, deps = {}) => {
	const id = requireVideoId(videoId);
	const end = toReportDate(endDate, 'endDate') || todayPacific();
	const start = toReportDate(startDate, 'startDate') || LIFETIME_START;
	if (start > end) throw new Error(`startDate (${start}) is after endDate (${end})`);
	if (DRY_RUN) return {...fakeAnalytics(id), startDate: start, endDate: end};

	const common = {ids: 'channel==MINE', startDate: start, endDate: end, filters: `video==${id}`};
	const [base, retention] = await Promise.all([
		runReport(common, BASE_METRICS, deps),
		runReport({...common, dimensions: 'elapsedVideoTimeRatio'}, RETENTION_METRICS, deps).catch((error) => ({error})),
	]);
	const totals = base.rows[0] || {};
	const result = {};
	for (const metric of BASE_METRICS) result[metric] = base.dropped.includes(metric) ? null : toNumber(totals[metric]);
	if (retention.error) {
		result.retention = [];
		result.retentionError = retention.error.message;
	} else {
		const noRelative = retention.dropped.includes('relativeRetentionPerformance');
		result.retention = retention.rows
			.map((row) => ({
				t: toNumber(row.elapsedVideoTimeRatio),
				watchRatio: toNumber(row.audienceWatchRatio),
				relativePerformance: noRelative ? null : toNumber(row.relativeRetentionPerformance),
			}))
			.sort((a, b) => a.t - b.t);
	}
	result.startDate = start;
	result.endDate = end;
	return result;
};

// ---------------------------------------------------------------------------------------------------------------
// Test hooks. Not part of the app API.

export const _internal = {
	SCOPES,
	CHUNK_SIZE,
	CHUNK_UNIT,
	MAX_RETRIES,
	MSG,
	accessToken,
	backoffMs,
	buildUploadMetadata,
	chunkAt,
	cleanTags,
	createPkce,
	fakeAnalytics,
	fakeStats,
	mapReportRows,
	mapVideoStats,
	parseRange,
	planChunks,
	rejectedMetric,
	setStore,
	truncateBytes,
	truncateChars,
};
