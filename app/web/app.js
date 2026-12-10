// Animated Shorts — front-end entry: router, sidebar and live events.
import {$, $$, api, clearHandlers, emitLocal, esc, paintIcons, state, toast, JOB_LABEL} from './js/core.js';
import {activity, create, jobView, library, story} from './js/make.js';
import {overview, brandView} from './js/brands.js';
import {discoverView, ideasView, performanceView, publishView} from './js/grow.js';
import {accountsView, channelsView, settingsView} from './js/setup.js';

const views = {
	home: overview,
	brand: brandView,
	library,
	story,
	create,
	ideas: ideasView,
	discover: discoverView,
	publish: publishView,
	performance: performanceView,
	activity,
	job: jobView,
	channels: channelsView,
	accounts: accountsView,
	settings: settingsView,
};
const NAV_PARENT = {story: 'library', job: 'activity'};

// ------------------------------------------------------------------ sidebar: two modes
// Outside a brand: Overview + the list of brands. Inside a brand: that brand's own pages.
const BRAND_VIEWS = new Set(['brand', 'library', 'create', 'ideas', 'discover', 'publish', 'performance', 'activity', 'channels', 'story', 'job']);
const hue = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);
const initials = (n) => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const avatar = (b, cls = 'mini') => (b.logo ? `<img class="avatar ${cls}" src="${b.logo}" alt="">` : `<span class="avatar ${cls}" style="--h:${hue(b.id)}">${esc(initials(b.name))}</span>`);
const link = (key, href, ic, label, extra = '') => `<a href="${href}" data-nav="${key}"><i data-icon="${ic}"></i><span>${label}</span>${extra}</a>`;

const loadBrands = async () => {
	try {
		const acc = await api('/api/accounts');
		state.brands = acc.brands || [];
		$('#dryRun').hidden = !acc.dryRun;
	} catch {
		/* server restarting */
	}
};

const renderNav = (active) => {
	const b = state.brand && state.brands.find((x) => x.id === state.brand);
	const nav = $('#nav');
	if (b) {
		const id = encodeURIComponent(b.id);
		nav.innerHTML = `
			<a class="nav-back" href="#/home"><i data-icon="back"></i><span>All brands</span></a>
			<div class="nav-brand">${avatar(b, 'md')}<div><b>${esc(b.name)}</b><span class="nb-status"><i class="d yt ${b.youtube?.connected ? 'on' : ''}"></i>YouTube <i class="d ig ${b.instagram?.connected ? 'on' : ''}"></i>Instagram</span></div></div>
			${link('brand', `#/brand/${id}`, 'home', 'Dashboard')}
			${link('library', `#/library?brand=${id}`, 'grid', 'Videos')}
			${link('ideas', `#/ideas?channel=${id}`, 'bulb', 'Ideas')}
			${link('create', `#/create?channel=${id}`, 'wand', 'Custom video')}
			${link('discover', `#/discover?brand=${id}`, 'search', 'Discover')}
			${link('publish', `#/publish?brand=${id}`, 'send', 'Publish')}
			${link('performance', `#/performance?brand=${id}`, 'chart', 'Performance')}
			${link('activity', `#/activity?brand=${id}`, 'pulse', 'Activity', '<span class="badge" id="activeCount" hidden></span>')}
			${link('channels', `#/channels?id=${id}`, 'sliders', 'Brand settings')}`;
	} else {
		nav.innerHTML = `
			${link('home', '#/home', 'home', 'Overview')}
			<div class="nav-h"><span>Brands</span><button type="button" class="nav-add" id="navAddBrand" title="New brand" aria-label="New brand">+</button></div>
			${state.brands.map((x) => `<a href="#/brand/${encodeURIComponent(x.id)}" data-nav="brand:${esc(x.id)}">${avatar(x)}<span class="nb-name">${esc(x.name)}</span><span class="nb-dots"><i class="d yt ${x.youtube?.connected ? 'on' : ''}"></i><i class="d ig ${x.instagram?.connected ? 'on' : ''}"></i></span></a>`).join('')}
			<div class="nav-sep"></div>
			${link('accounts', '#/accounts', 'key', 'Connections')}
			${link('settings', '#/settings', 'sliders', 'Settings')}`;
		$('#navAddBrand').addEventListener('click', async () => {
			const name = prompt('Name of the new brand?');
			if (!name?.trim()) return;
			try {
				const c = await api('/api/channels', {method: 'POST', body: {name: name.trim()}});
				await loadBrands();
				location.hash = `#/brand/${c.id}`;
			} catch (e) {
				toast(e.message, 'err');
			}
		});
	}
	$$('#nav [data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === active));
	paintIcons(nav);
	renderSidebar();
};
window.addEventListener('brands-changed', async () => {
	await loadBrands();
	route();
});

const refreshJobs = async () => {
	state.jobs = await api('/api/jobs');
	renderSidebar();
};

const renderSidebar = () => {
	const active = state.jobs.filter((j) => j.status === 'running' || j.status === 'queued');
	const badge = $('#activeCount');
	if (badge) {
		badge.hidden = !active.length;
		badge.textContent = active.length;
	}
	const run = state.jobs.find((j) => j.status === 'running');
	const now = $('#nowRunning');
	if (run) {
		const done = run.steps.filter((s) => s.status === 'done').length;
		const cur = run.steps.find((s) => s.status === 'running');
		now.hidden = false;
		now.innerHTML = `<a href="#/job/${run.id}" style="text-decoration:none"><span class="small muted">${esc(cur?.label || 'Working')}…</span><b>${esc(run.title)}</b><div class="bar"><span style="width:${Math.round(((done + 0.4) / run.steps.length) * 100)}%"></span></div></a>`;
	} else now.hidden = true;
};

const connectEvents = () => {
	const es = new EventSource('/api/events');
	es.addEventListener('job', (e) => {
		const j = JSON.parse(e.data);
		const i = state.jobs.findIndex((x) => x.id === j.id);
		const prev = i >= 0 ? state.jobs[i] : null;
		if (i >= 0) state.jobs[i] = j;
		else state.jobs.unshift(j);
		renderSidebar();
		if (prev && prev.status !== j.status) {
			if (j.status === 'done') toast(`${JOB_LABEL[j.type] || j.type} finished: ${j.title}`);
			if (j.status === 'failed') toast(`${JOB_LABEL[j.type] || j.type} failed: ${j.error || ''}`, 'err');
		}
		emitLocal('job', j);
	});
	es.addEventListener('log', (e) => emitLocal('log', JSON.parse(e.data)));
	es.addEventListener('stories', () => emitLocal('stories'));
	es.addEventListener('posts', () => emitLocal('posts'));
	es.addEventListener('postlog', (e) => {
		const {line} = JSON.parse(e.data);
		if (/failed/.test(line)) toast(line.replace(/^\[[^\]]+\]\s*/, ''), 'err');
	});
};

const checkHealth = async () => {
	try {
		const {checks} = await api('/api/system');
		const bad = checks.filter((c) => c.required && !c.ok);
		const h = $('#health');
		h.className = `health ${bad.length ? 'bad' : 'ok'}`;
		h.innerHTML = `<span class="dot"></span><span>${bad.length ? `${bad.length} setup issue${bad.length > 1 ? 's' : ''}` : 'System ready'}</span>`;
		h.onclick = bad.length ? () => (location.hash = '#/settings') : null;
	} catch {
		/* server restarting */
	}
};

const route = async () => {
	const raw = location.hash.replace(/^#\/?/, '');
	const [pathPart, qs = ''] = raw.split('?');
	const [name = 'home', ...params] = pathPart.split('/');
	const v = views[name] ? name : 'home';
	const query = new URLSearchParams(qs);
	if (!state.brands.length) await loadBrands();
	if (v === 'brand') state.brand = decodeURIComponent(params[0] || '');
	else if (BRAND_VIEWS.has(v)) state.brand = query.get('brand') || query.get('channel') || (v === 'channels' && query.get('id')) || state.brand || state.brands[0]?.id || null;
	else state.brand = null;
	renderNav(NAV_PARENT[v] || v);
	clearHandlers();
	try {
		await views[v](params.map(decodeURIComponent), query);
	} catch (e) {
		$('#view').innerHTML = `<div class="empty-state"><h2>Something went wrong</h2><p>${esc(e.message)}</p><a class="btn" href="#/home">Back home</a></div>`;
	}
	paintIcons($('#view'));
};

window.addEventListener('hashchange', () => {
	route();
	$('#view').focus({preventScroll: true});
	window.scrollTo(0, 0);
});
paintIcons();
if (document.readyState === 'complete') connectEvents();
else window.addEventListener('load', connectEvents, {once: true});
refreshJobs().catch(() => {});
checkHealth();
setInterval(checkHealth, 60000);
route();
