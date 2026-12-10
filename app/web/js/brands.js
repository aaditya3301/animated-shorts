// Overview (all brands) and the brand page. A brand = one YouTube channel + one Instagram account,
// with its own ideas, videos, schedule and numbers.
// Visual direction from unslop by Damir Sokolovsky (@heydamir), CC BY 4.0: quiet chrome, the video frames
// as the one rich moment, timecode tags in mono as the signature.
import {$, $$, JOB_LABEL, action, api, clearHandlers, esc, fmtDur, fmtNum, icon, on, platformIcon, post, toast, view} from './core.js';

// ------------------------------------------------------------------ shared bits

const initials = (name) =>
	String(name || '?')
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => w[0].toUpperCase())
		.join('');
const hue = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);

export const brandAvatar = (b, cls = '') => (b.logo ? `<img class="avatar ${cls}" src="${b.logo}" alt="">` : `<span class="avatar ${cls}" style="--h:${hue(b.id)}">${esc(initials(b.name))}</span>`);

/** Timecode tag: "Today 19:00", "Fri 11:00", "12 Dec 11:00" (24 h, mono). */
const tc = (ms) => {
	if (!ms) return '';
	const d = new Date(ms);
	const now = new Date();
	const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
	const diff = Math.round((day(d) - day(now)) / 86400000);
	const hm = d.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit', hour12: false});
	const label = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : Math.abs(diff) < 7 ? d.toLocaleDateString('en-GB', {weekday: 'short'}) : d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
	return `${label} ${hm}`;
};
const tcTag = (ms) => `<span class="tc">${esc(tc(ms))}</span>`;

const weekChange = (daily) => {
	const sum = (a) => a.reduce((s, d) => s + d.views, 0);
	const last = sum(daily.slice(-7));
	const prev = sum(daily.slice(-14, -7));
	if (!last && !prev) return 'No views yet';
	const diff = last - prev;
	return `${diff >= 0 ? '+' : '−'}${fmtNum(Math.abs(diff))} vs previous 7 days`;
};

const stat = (label, value, note = '') => `<div class="stat"><span>${label}</span><b>${value}</b>${note ? `<em>${note}</em>` : ''}</div>`;

/** Views per day, last 14 days. Today carries the accent, everything else is a neutral step. */
const viewsChart = (daily) => {
	const max = Math.max(1, ...daily.map((d) => d.views));
	const label = (d) => new Date(d.day + 'T12:00:00').toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
	const last = daily.length - 1;
	return `<div class="chart">${daily
		.map((d, i) => `<div class="col ${i === last ? 'today' : ''}" title="${label(d)}: ${d.views.toLocaleString()} views">${d.views ? `<span class="val">${fmtNum(d.views)}</span>` : ''}<div class="bar" style="height:${Math.max(2, (d.views / max) * 100)}%"></div></div>`)
		.join('')}</div><div class="axis">${daily.map((d, i) => `<span>${i % 3 === last % 3 ? label(d) : ''}</span>`).join('')}</div>${daily.some((d) => d.views) ? '' : '<p class="chart-note">Views fill in once videos are live. They sync every 3 hours</p>'}`;
};

/** The moment: real 9:16 frames of the videos, like a storyboard strip. */
const frame = (s, {brand} = {}) =>
	`<a class="frame" href="#/story/${s.slug}?tab=publish"><div class="shot">${s.poster ? `<img src="${s.poster}" alt="" loading="lazy">` : ''}${s.duration ? `<span class="tc">${fmtDur(s.duration)}</span>` : ''}</div><b>${esc(s.title)}</b>${brand ? `<span class="sub">${esc(brand)}</span>` : ''}</a>`;
const makingFrame = (j) =>
	`<a class="frame making" href="#/job/${j.id}"><div class="shot"><span><span class="pulse-dot"></span><br>${esc(j.steps.find((s) => s.status === 'running')?.label || 'Waiting in line')}</span></div><b>${esc(j.title)}</b><span class="sub">${esc(JOB_LABEL[j.type] || j.type)}</span></a>`;

const upNext = (list, {brand = true} = {}) =>
	list.length
		? list.map((p) => `<a class="list-row" href="#/story/${p.slug}?tab=publish">${platformIcon(p.platform)}<div><b>${esc(p.title)}</b><span class="sub">${brand && p.brand ? `${esc(p.brand)} · ` : ''}${p.status === 'queued-on-platform' ? 'Uploaded, goes live on time' : p.status === 'scheduled' ? 'Waiting for its slot' : esc(p.status)}</span></div>${tcTag(p.scheduledAt)}</a>`).join('')
		: '<p class="muted">Nothing scheduled</p>';

/** "Generate" control: how many videos, then one click. */
const generateBox = (b, {primary = false} = {}) => `
	<div class="gen" data-gen="${esc(b.id)}">
		<div class="stepper"><button type="button" class="btn icon" data-minus aria-label="Fewer">−</button><b data-n>1</b><button type="button" class="btn icon" data-plus aria-label="More">+</button></div>
		<button class="btn ${primary ? 'primary lg' : ''}" data-go><span data-label>Generate video</span></button>
	</div>`;

const bindGenerate = (root, brands, after) => {
	$$('[data-gen]', root).forEach((box) => {
		let n = 1;
		const b = brands.find((x) => x.id === box.dataset.gen);
		const set = () => {
			$('[data-n]', box).textContent = n;
			$('[data-label]', box).textContent = n === 1 ? 'Generate video' : `Generate ${n} videos`;
		};
		$('[data-minus]', box).addEventListener('click', (e) => (e.stopPropagation(), (n = Math.max(1, n - 1)), set()));
		$('[data-plus]', box).addEventListener('click', (e) => (e.stopPropagation(), (n = Math.min(6, n + 1)), set()));
		$('[data-go]', box).addEventListener(
			'click',
			action(async (e) => {
				e.stopPropagation();
				const jobs = await post('/api/generate', {channel: b.id, count: n});
				toast(`${b.name}: ${jobs.length} video${jobs.length === 1 ? '' : 's'} queued`);
				after?.();
			}),
		);
	});
};

const newBrand = action(async () => {
	const name = prompt('Name of the new brand');
	if (!name?.trim()) return;
	const c = await post('/api/channels', {name: name.trim()});
	window.dispatchEvent(new Event('brands-changed'));
	location.hash = `#/brand/${c.id}`;
});

const accountLine = (b) =>
	`<span><i class="d yt ${b.youtube.connected ? 'on' : ''}"></i> YouTube${b.youtube.connected ? ` · ${esc(b.youtube.title || 'connected')}` : ', not connected'}</span><span><i class="d ig ${b.instagram.connected ? 'on' : ''}"></i> Instagram${b.instagram.connected ? ` · @${esc(b.instagram.username)}` : ', not connected'}</span>`;

// ------------------------------------------------------------------ overview

export const overview = async () => {
	clearHandlers();
	const d = await api('/api/dashboard');
	const t = d.totals;
	const making = d.activeJobs.filter((j) => ['auto', 'create'].includes(j.type));
	const next = d.upcoming[0];
	const v = view();
	v.innerHTML = `
		<div class="page-head">
			<div><h1>Overview</h1><p>${t.brands} brand${t.brands === 1 ? '' : 's'} · ${t.scheduled} video${t.scheduled === 1 ? '' : 's'} scheduled</p></div>
			<button class="btn" id="addBrand">${icon('plus')} New brand</button>
		</div>
		${d.alerts.filter((a) => !/^Dry-run/.test(a)).map((a) => `<div class="alert warn" style="margin-bottom:12px">${icon('alert')} ${esc(a)}</div>`).join('')}
		<div class="stats">
			${stat('Views, last 7 days', fmtNum(t.views7), weekChange(d.daily))}
			${stat('Videos posted', fmtNum(t.published), `${fmtNum(t.views)} views all-time`)}
			${stat('Scheduled', t.scheduled, next ? `Next ${tc(next.scheduledAt)}` : 'Nothing in the queue')}
			${stat('Accounts connected', `${t.youtube + t.instagram}<small>/${t.brands * 2}</small>`, `YouTube ${t.youtube}/${t.brands} · Instagram ${t.instagram}/${t.brands}`)}
		</div>
		<div class="board">
			<div class="card pad">
				<div class="section-title"><h2>Views per day</h2><span class="small muted">All brands, last 14 days</span></div>
				${viewsChart(d.daily)}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>Up next</h2><a href="#/publish">Schedule</a></div>
				${upNext(d.upcoming.slice(0, 5))}
				${d.top.length ? `<div class="sub-title">Top videos</div>${d.top.map((p, i) => `<a class="list-row" href="#/story/${p.slug}?tab=publish"><span class="rank">${i + 1}</span><div><b>${esc(p.title)}</b><span class="sub">${esc(p.brand)}</span></div><span class="num">${fmtNum(p.views)}</span></a>`).join('')}` : ''}
			</div>
		</div>
		${
			d.readyList.length || making.length
				? `<div class="card pad" style="margin-bottom:16px">
			<div class="section-title"><h2>Ready for approval</h2><span class="small muted">${d.readyList.length} ready${making.length ? ` · ${making.length} being made` : ''}</span></div>
			<div class="storyboard">${making.map(makingFrame).join('')}${d.readyList.map((s) => frame(s, {brand: d.brands.length > 1 ? s.brand : ''})).join('')}</div>
		</div>`
				: ''
		}
		<div class="card">
			<div class="brand-rows">
				<div class="brand-row head"><span>Brand</span><span class="n">Views 7d</span><span class="n">Posted</span><span class="n">Scheduled</span><span class="n">To approve</span><span></span></div>
				${d.brands
					.map(
						(b) => `<div class="brand-row" data-open="${esc(b.id)}" tabindex="0">
					<div class="who">${brandAvatar(b)}<div><b>${esc(b.name)}</b><span class="nb-status">${accountLine(b)}</span></div></div>
					<span class="n">${fmtNum(b.views7)}</span><span class="n">${b.published}</span><span class="n">${b.scheduled}</span><span class="n">${b.ready}</span>
					${generateBox(b)}
				</div>`,
					)
					.join('')}
			</div>
		</div>`;
	$('#addBrand').addEventListener('click', newBrand);
	$$('[data-open]', v).forEach((el) => {
		const open = (e) => !e.target.closest('[data-gen]') && (location.hash = `#/brand/${el.dataset.open}`);
		el.addEventListener('click', open);
		el.addEventListener('keydown', (e) => e.key === 'Enter' && e.target === el && open(e));
	});
	bindGenerate(v, d.brands, overview);
	on('job', (j) => ['done', 'failed', 'cancelled', 'queued'].includes(j.status) && overview());
	on('posts', () => overview());
};

// ------------------------------------------------------------------ brand page

export const brandView = async ([id]) => {
	clearHandlers();
	const [b, acc] = await Promise.all([api(`/api/brands/${encodeURIComponent(id)}`), api('/api/accounts')]);
	const a = acc.brands.find((x) => x.id === b.id) || {};
	const yt = a.youtube || {};
	const ig = a.instagram || {};
	const making = b.jobs.filter((j) => ['auto', 'create'].includes(j.type));
	const v = view();
	v.innerHTML = `
		<div class="brand-head">
			${brandAvatar(b, 'lg')}
			<div class="who"><h1>${esc(b.name)}</h1><p>${esc(b.niche || '')}</p><div class="acc nb-status">${accountLine(b)}</div></div>
			<div class="gen-bar">${generateBox(b, {primary: true})}<span class="note">${b.ideas ? `${b.ideas} ideas ready` : 'New ideas are made first'} · about 10–15 min per video</span></div>
		</div>
		<div class="stats">
			${stat('Views, last 7 days', fmtNum(b.views7), weekChange(b.daily))}
			${stat('Videos posted', b.published, `${fmtNum(b.views)} views all-time`)}
			${stat('Scheduled', b.scheduled, b.nextPost ? `Next ${tc(b.nextPost.at)}` : `Slots ${esc((b.slots || []).join(', '))}`)}
			${stat('Ideas in inbox', b.ideas, b.topIdeas[0] ? `Next: ${esc(b.topIdeas[0].title)}` : 'Refilled automatically')}
		</div>
		<div class="card pad" style="margin-bottom:16px">
			<div class="section-title"><h2>Ready for approval</h2><a href="#/library?brand=${esc(b.id)}">All videos</a></div>
			${b.readyList.length || making.length ? `<div class="storyboard">${making.map(makingFrame).join('')}${b.readyList.map((s) => frame(s)).join('')}</div>` : '<p class="muted">Nothing waiting. Generate a few videos, then approve them here</p>'}
		</div>
		<div class="board">
			<div class="card pad">
				<div class="section-title"><h2>Views per day</h2><span class="small muted">Last 14 days</span></div>
				${viewsChart(b.daily)}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>Up next</h2><span class="tc">${esc((b.slots || []).join(' · '))}</span></div>
				${upNext(b.upcomingList, {brand: false})}
			</div>
		</div>
		<div class="split">
			<div class="card pad">
				<div class="section-title"><h2>Recent posts</h2><a href="#/performance?brand=${esc(b.id)}">Performance</a></div>
				${b.postedList.length ? b.postedList.map((p) => `<a class="list-row" href="#/story/${p.slug}?tab=publish">${platformIcon(p.platform)}<div><b>${esc(p.title)}</b><span class="sub">${esc(tc(p.publishedAt))}${p.verdict ? ` · ${esc(p.verdict)}` : ''}</span></div><span class="num">${fmtNum(p.metrics?.views || 0)}</span></a>`).join('') : '<p class="muted">Nothing posted yet</p>'}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>Next ideas</h2><a href="#/ideas?channel=${esc(b.id)}">All ideas</a></div>
				${b.topIdeas.length ? b.topIdeas.map((i, n) => `<div class="list-row"><span class="rank">${n + 1}</span><div><b>${esc(i.title)}</b><span class="sub">${esc(i.format || '')}</span></div><span class="num">${i.score || ''}</span></div>`).join('') : '<p class="muted">The inbox is empty. New ideas are made when you generate</p>'}
			</div>
		</div>
		<div class="section-title" style="margin-top:8px"><h2>Accounts</h2></div>
		<div class="split">
			<div class="card pad conn">
				<div class="section-title"><h2 class="row">${platformIcon('youtube')} YouTube</h2><span class="pill ${yt.connected ? 'done' : ''}">${yt.connected ? 'Connected' : 'Not connected'}</span></div>
				${
					yt.connected
						? `<p>${esc(yt.channel?.title || '')}</p>${yt.missingScopes?.length ? '<div class="alert warn" style="margin-bottom:12px">Some permissions are missing. Reconnect and tick every box</div>' : ''}<div class="row"><button class="btn" id="ytConnect">Reconnect</button><button class="btn ghost danger" id="ytOff">Disconnect</button></div>`
						: yt.configured
							? `<p>Sign in with the Google account that owns this brand's channel and pick that channel</p><div class="row"><button class="btn" id="ytConnect">Connect YouTube</button></div>`
							: `<p>Add the Google OAuth client once in <a href="#/accounts">Connections</a>. All brands share it</p>`
				}
			</div>
			<div class="card pad conn">
				<div class="section-title"><h2 class="row">${platformIcon('instagram')} Instagram</h2><span class="pill ${ig.connected ? 'done' : ''}">${ig.connected ? 'Connected' : 'Not connected'}</span></div>
				${
					ig.connected
						? `<p>@${esc(ig.username || '')} · ${ig.daysLeft != null ? `renews itself, <span class="tc">${ig.daysLeft} days</span> left` : 'does not expire'}</p><div class="row"><button class="btn" id="igRefresh">Refresh</button><button class="btn ghost danger" id="igOff">Disconnect</button></div>`
						: `<p>Paste this brand's Instagram token. <a href="#/accounts">How to get one</a></p><div class="row"><input class="input mono" id="igToken" placeholder="IGAA…" style="flex:1;min-width:200px"><button class="btn" id="igSave">Connect</button></div>`
				}
			</div>
		</div>`;

	bindGenerate(v, [b], () => brandView([id]));
	const changed = () => (window.dispatchEvent(new Event('brands-changed')), brandView([id]));
	const body = (extra = {}) => ({brand: b.id, ...extra});
	$('#ytConnect')?.addEventListener(
		'click',
		action(async () => {
			const {url} = await api(`/api/accounts/youtube/connect?brand=${encodeURIComponent(b.id)}`);
			window.open(url, '_blank');
			toast('Approve access in the new tab, then come back here');
		}),
	);
	$('#ytOff')?.addEventListener('click', action(async () => (await post('/api/accounts/youtube/disconnect', body()), changed())));
	$('#igSave')?.addEventListener(
		'click',
		action(async () => {
			const r = await post('/api/accounts/instagram', body({accessToken: $('#igToken').value}));
			toast(`${b.name}: connected @${r.username}`);
			changed();
		}),
	);
	$('#igRefresh')?.addEventListener('click', action(async () => (await post('/api/accounts/instagram/refresh', body()), toast('Instagram login refreshed'), changed())));
	$('#igOff')?.addEventListener('click', action(async () => (await post('/api/accounts/instagram/disconnect', body()), changed())));
	window.addEventListener('focus', function once() {
		window.removeEventListener('focus', once);
		if (location.hash.startsWith(`#/brand/${id}`)) changed();
	});
	on('job', (j) => (j.input?.channel || 'main') === b.id && ['done', 'failed', 'cancelled', 'queued'].includes(j.status) && brandView([id]));
	on('posts', () => brandView([id]));
};
