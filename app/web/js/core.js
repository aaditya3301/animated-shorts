// Shared front-end helpers: icons, DOM, API, toasts, formatting, live events.

const ICONS = {
	home: '<path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
	grid: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
	plus: '<path d="M12 5v14M5 12h14"/>',
	pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
	sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
	bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z"/>',
	search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
	send: '<path d="M4 12 20 4l-6 16-3-7z"/>',
	chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
	tv: '<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M8 21h8"/>',
	link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
	play: '<path d="M7 4.5v15l12-7.5z"/>',
	film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M17 8h4M3 16h4M17 16h4"/>',
	mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
	image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
	wand: '<path d="m15 4 1 2 2 1-2 1-1 2-1-2-2-1 2-1zM5 19 16 8"/>',
	folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
	trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
	check: '<path d="m5 12 5 5 9-10"/>',
	x: '<path d="M6 6l12 12M18 6 6 18"/>',
	back: '<path d="M15 5l-7 7 7 7"/>',
	external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
	download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
	sparkle: '<path d="M12 3c.5 4 2 5.5 6 6-4 .5-5.5 2-6 6-.5-4-2-5.5-6-6 4-.5 5.5-2 6-6z"/>',
	refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
	stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
	volume: '<path d="M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 0 1 0 6"/>',
	users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20a7 7 0 0 1 14 0M16 4a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 4 6"/>',
	key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',
	calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
	clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
	alert: '<path d="M12 3 2 20h20zM12 10v4M12 17v.5"/>',
	youtube: '<rect x="2" y="5" width="20" height="14" rx="4"/><path d="m10 9 5 3-5 3z"/>',
	instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1"/>',
	record: '<circle cx="12" cy="12" r="6"/>',
};
export const icon = (name, cls = '') =>
	`<i data-icon="${name}" class="${cls}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg></i>`;
export const paintIcons = (root = document) => root.querySelectorAll('i[data-icon]:empty').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
export const view = () => $('#view');

export const api = async (path, opts = {}) => {
	const isBlob = opts.body instanceof Blob;
	const res = await fetch(path, {
		method: opts.method || 'GET',
		headers: opts.body && !isBlob ? {'content-type': 'application/json'} : isBlob ? {'content-type': opts.body.type || 'application/octet-stream'} : {},
		body: opts.body ? (isBlob ? opts.body : JSON.stringify(opts.body)) : undefined,
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
	return data;
};
export const post = (path, body = {}) => api(path, {method: 'POST', body});
export const put = (path, body = {}) => api(path, {method: 'PUT', body});
export const del = (path) => api(path, {method: 'DELETE'});

export const toast = (msg, kind = '') => {
	const el = document.createElement('div');
	el.className = `toast ${kind}`;
	el.textContent = msg;
	$('#toasts').append(el);
	setTimeout(() => el.remove(), 4500);
};

export const confirmDialog = (title, body, okLabel = 'Delete') =>
	new Promise((resolve) => {
		const d = $('#confirm');
		$('#confirmTitle').textContent = title;
		$('#confirmBody').textContent = body;
		$('#confirmOk').textContent = okLabel;
		d.returnValue = '';
		d.onclose = () => resolve(d.returnValue === 'ok');
		d.showModal();
	});

/** Wrap an async click handler: disables the button while running, toasts errors. */
export const action = (fn) => async (e) => {
	const b = e?.currentTarget;
	if (b) b.disabled = true;
	try {
		await fn(e);
	} catch (err) {
		toast(err.message, 'err');
	} finally {
		if (b && document.body.contains(b)) b.disabled = false;
	}
};

// ------------------------------------------------------------------ formatting
export const fmtDur = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
export const fmtAgo = (ms) => {
	if (!ms) return '';
	const s = (Date.now() - ms) / 1000;
	if (s < 0) return fmtWhen(ms);
	if (s < 60) return 'just now';
	if (s < 3600) return `${Math.floor(s / 60)} min ago`;
	if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
	return new Date(ms).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
};
export const fmtWhen = (ms) => {
	if (!ms) return '';
	const d = new Date(ms);
	const today = new Date();
	const tom = new Date(Date.now() + 86400000);
	const day = d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === tom.toDateString() ? 'Tomorrow' : d.toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short'});
	return `${day} ${d.toLocaleTimeString(undefined, {hour: '2-digit', minute: '2-digit'})}`;
};
export const fmtElapsed = (a, b) => {
	if (!a) return '';
	const s = Math.max(0, Math.round(((b || Date.now()) - a) / 1000));
	return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};
export const fmtNum = (n) => (n == null ? '–' : n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n)));
export const fmtTokens = fmtNum;
export const totalIn = (u) => (u ? (u.input || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0) : 0);

/** Same rule as app/lib/channels.mjs engineFor. */
export const voiceEngine = (id) => (String(id || '').startsWith('el:') ? 'elevenlabs' : /Neural$/.test(String(id || '')) ? 'edge' : 'kokoro');
export const LANG = {'en-us': 'English', 'en-gb': 'English (UK)', hi: 'Hindi', en: 'English'};
const STATUS = {
	rendered: 'Rendered',
	outdated: 'Needs re-render',
	ready: 'Ready to render',
	draft: 'Draft',
	empty: 'Empty',
	running: 'Working',
	queued: 'Queued',
	done: 'Done',
	failed: 'Failed',
	cancelled: 'Cancelled',
	scheduled: 'Scheduled',
	uploading: 'Uploading',
	publishing: 'Publishing',
	published: 'Published',
	'queued-on-platform': 'Scheduled on YouTube',
	inbox: 'Inbox',
	used: 'Used',
	archived: 'Archived',
	winner: 'Winner',
	flop: 'Needs a fix',
	ok: 'On track',
	'too-early': 'Too early',
	'no-data': 'No data yet',
};
const STATUS_CLASS = {scheduled: 'queued', uploading: 'running', publishing: 'running', published: 'done', 'queued-on-platform': 'queued', inbox: 'queued', used: 'done', archived: 'draft', winner: 'done', flop: 'failed', ok: 'ready', 'too-early': 'draft', 'no-data': 'draft'};
export const statusPill = (s) => `<span class="pill ${STATUS_CLASS[s] || s}">${['running', 'uploading', 'publishing'].includes(s) ? '<span class="spinner"></span>' : ''}${STATUS[s] || esc(s)}</span>`;
export const JOB_LABEL = {auto: 'New video', create: 'New video', revise: 'Revision', render: 'Render', revoice: 'Re-voice', stills: 'Preview', research: 'Research', ideas: 'Ideas', discover: 'Discover', breakdown: 'Breakdown'};
export const platformIcon = (p) => `<span class="plat ${p}">${icon(p === 'youtube' ? 'youtube' : 'instagram')}</span>`;

// ------------------------------------------------------------------ live events (scoped to the current view)
const handlers = {};
export const on = (type, fn) => (handlers[type] ||= []).push(fn);
export const clearHandlers = () => Object.keys(handlers).forEach((k) => (handlers[k] = []));
export const emitLocal = (type, data) => (handlers[type] || []).forEach((fn) => fn(data));
export const state = {jobs: [], voices: null, channels: null, brand: null, brands: []};
