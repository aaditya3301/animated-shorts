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

/** Sidebar list of brands with YouTube / Instagram status dots. */
const hue = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);
const renderBrands = async () => {
	try {
		const {brands} = await api('/api/accounts');
		const initials = (n) => String(n).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
		$('#navBrands').innerHTML = brands
			.map(
				(b) => `<a href="#/brand/${esc(b.id)}" data-nav="brand:${esc(b.id)}"><span class="avatar mini" style="--h:${hue(b.id)}">${esc(initials(b.name))}</span><span class="nb-name">${esc(b.name)}</span><span class="nb-dots"><i class="d yt ${b.youtube?.connected ? 'on' : ''}" title="YouTube ${b.youtube?.connected ? 'connected' : 'not connected'}"></i><i class="d ig ${b.instagram?.connected ? 'on' : ''}" title="Instagram ${b.instagram?.connected ? 'connected' : 'not connected'}"></i></span></a>`,
			)
			.join('');
		const key = location.hash.startsWith('#/brand/') ? `brand:${location.hash.slice(8).split(/[/?]/)[0]}` : '';
		$$('#navBrands [data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
	} catch {
		/* server restarting */
	}
};
window.addEventListener('brands-changed', renderBrands);
$('#navAddBrand').addEventListener('click', async () => {
	const name = prompt('Name of the new brand (e.g. "Paisa Explained")?');
	if (!name?.trim()) return;
	try {
		const c = await api('/api/channels', {method: 'POST', body: {name: name.trim()}});
		await renderBrands();
		location.hash = `#/brand/${c.id}`;
	} catch (e) {
		toast(e.message, 'err');
	}
});

const refreshJobs = async () => {
	state.jobs = await api('/api/jobs');
	renderSidebar();
};

const renderSidebar = () => {
	const active = state.jobs.filter((j) => j.status === 'running' || j.status === 'queued');
	const badge = $('#activeCount');
	badge.hidden = !active.length;
	badge.textContent = active.length;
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
	const key = v === 'brand' ? `brand:${params[0]}` : v;
	$$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === key || NAV_PARENT[v] === a.dataset.nav));
	clearHandlers();
	try {
		await views[v](params.map(decodeURIComponent), new URLSearchParams(qs));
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
renderBrands();
checkHealth();
setInterval(checkHealth, 60000);
route();
