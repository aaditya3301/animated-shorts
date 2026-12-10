// Overview (all brands) and the brand page. A brand = one YouTube channel + one Instagram account,
// with its own ideas, videos, schedule and numbers.
import {$, $$, JOB_LABEL, action, api, clearHandlers, esc, fmtAgo, fmtDur, fmtNum, fmtWhen, icon, on, platformIcon, post, statusPill, toast, view} from './core.js';

// ------------------------------------------------------------------ shared bits

const initials = (name) =>
	String(name || '?')
		.split(/\s+/)
		.filter(Boolean)
		.slice(0, 2)
		.map((w) => w[0].toUpperCase())
		.join('');
const hue = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);

export const brandAvatar = (b, size = 44) =>
	b.logo
		? `<img class="avatar" src="${b.logo}" alt="" style="width:${size}px;height:${size}px">`
		: `<span class="avatar" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.38)}px;--h:${hue(b.id)}">${esc(initials(b.name))}</span>`;

const platChip = (kind, on, label) => `<span class="plat-chip ${kind} ${on ? 'on' : 'off'}">${icon(kind)}<span>${esc(label)}</span></span>`;

/** Bar chart of views per day (HTML bars, so labels stay crisp). */
const viewsChart = (daily, {height = 150} = {}) => {
	const max = Math.max(1, ...daily.map((d) => d.views));
	if (!daily.some((d) => d.views))
		return `<div class="chart-empty" style="height:${height}px">${icon('chart')}<span>Views appear here after your first posts go live. Numbers sync every 3 hours.</span></div>`;
	const label = (d) => new Date(d.day + 'T12:00:00').toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
	return `<div class="chart" style="height:${height}px">${daily
		.map((d, i) => `<div class="col" title="${label(d)}: ${d.views.toLocaleString()} views"><span class="val">${d.views ? fmtNum(d.views) : ''}</span><div class="bar" style="height:${Math.max(2, (d.views / max) * 100)}%"></div><span class="day">${i % 2 ? '' : label(d)}</span></div>`)
		.join('')}</div>`;
};

const stat = (value, label, accent = '') => `<div class="stat ${accent}"><b>${value}</b><span>${label}</span></div>`;

/** "Generate" control for one brand: how many videos, then one click. */
const generateBox = (b, {compact = false} = {}) => `
	<div class="gen ${compact ? 'compact' : ''}" data-gen="${esc(b.id)}">
		<div class="stepper"><button type="button" class="btn icon" data-minus aria-label="Fewer">−</button><b data-n>1</b><button type="button" class="btn icon" data-plus aria-label="More">+</button></div>
		<button class="btn primary ${compact ? '' : 'lg'}" data-go>${icon('sparkle')} <span data-label>Generate video</span></button>
	</div>`;

const bindGenerate = (root, brands, after) => {
	$$('[data-gen]', root).forEach((box) => {
		let n = 1;
		const b = brands.find((x) => x.id === box.dataset.gen);
		const set = () => {
			$('[data-n]', box).textContent = n;
			$('[data-label]', box).textContent = n === 1 ? 'Generate video' : `Generate ${n} videos`;
		};
		$('[data-minus]', box).addEventListener('click', (e) => (e.preventDefault(), (n = Math.max(1, n - 1)), set()));
		$('[data-plus]', box).addEventListener('click', (e) => (e.preventDefault(), (n = Math.min(6, n + 1)), set()));
		$('[data-go]', box).addEventListener(
			'click',
			action(async (e) => {
				e.preventDefault();
				const jobs = await post('/api/generate', {channel: b.id, count: n});
				toast(`${b.name}: ${jobs.length} video${jobs.length === 1 ? '' : 's'} queued. They're made one after another, about 10–15 minutes each.`);
				after?.();
			}),
		);
	});
};

const newBrand = action(async () => {
	const name = prompt('Name of the new brand (e.g. "Paisa Explained")?');
	if (!name?.trim()) return;
	const c = await post('/api/channels', {name: name.trim()});
	window.dispatchEvent(new Event('brands-changed'));
	location.hash = `#/brand/${c.id}`;
});

const jobLine = (j, brandName) =>
	`<a class="live-row" href="#/job/${j.id}">${statusPill(j.status)}<div><b>${esc(j.title)}</b><div class="sub">${brandName ? `${esc(brandName)} · ` : ''}${esc(JOB_LABEL[j.type] || j.type)} · ${esc(j.steps.find((s) => s.status === 'running')?.label || 'waiting in line')}</div></div></a>`;

// ------------------------------------------------------------------ overview

export const overview = async () => {
	clearHandlers();
	const d = await api('/api/dashboard');
	const t = d.totals;
	const name = Object.fromEntries(d.brands.map((b) => [b.id, b.name]));
	const v = view();
	v.innerHTML = `
		<div class="page-head hero-head">
			<div><div class="eyebrow">Command center</div><h1>Overview</h1><p>${t.brands} brand${t.brands === 1 ? '' : 's'} · everything at a glance. Open a brand to make and schedule its videos.</p></div>
			<div class="row"><button class="btn" id="addBrand">${icon('plus')} New brand</button></div>
		</div>
		${d.alerts.map((a) => `<div class="alert warn" style="margin-bottom:10px">${icon('alert')} ${esc(a)}</div>`).join('')}
		<div class="stats">
			${stat(t.brands, 'Brands', 'a1')}
			${stat(`${t.youtube}<small>/${t.brands}</small>`, 'YouTube connected', 'yt')}
			${stat(`${t.instagram}<small>/${t.brands}</small>`, 'Instagram connected', 'ig')}
			${stat(fmtNum(t.views7), 'Views · last 7 days', 'a2')}
			${stat(fmtNum(t.published), 'Videos posted', 'a3')}
			${stat(fmtNum(t.scheduled), 'Scheduled', 'a4')}
		</div>
		${d.activeJobs.length ? `<div class="card pad live"><div class="section-title"><h2><span class="pulse-dot"></span> Being made now</h2><a class="small" href="#/activity">Activity →</a></div>${d.activeJobs.map((j) => jobLine(j, name[j.input?.channel || 'main'])).join('')}</div>` : ''}
		<div class="split">
			<div class="card pad">
				<div class="section-title"><h2>${icon('chart')} Performance</h2><span class="small muted">all brands · ${fmtNum(t.views)} views all-time</span></div>
				${viewsChart(d.daily)}
				<div class="sub-title">Top videos</div>
				${
					d.top.length
						? d.top.map((p, i) => `<a class="list-row" href="#/story/${p.slug}?tab=publish"><span class="rank">${i + 1}</span>${platformIcon(p.platform)}<div><b>${esc(p.title)}</b><div class="sub">${esc(p.brand)}</div></div><span class="num">${fmtNum(p.views)}</span></a>`).join('')
						: '<p class="muted small">No posts with numbers yet.</p>'
				}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>${icon('calendar')} Pipeline</h2><a class="small" href="#/publish">Publish →</a></div>
				<div class="pipe">
					<div><b>${t.ideas}</b><span>ideas in inbox</span></div>
					<div><b>${t.making}</b><span>being made</span></div>
					<div><b>${t.ready}</b><span>ready to approve</span></div>
					<div><b>${t.scheduled}</b><span>scheduled</span></div>
				</div>
				<div class="sub-title">Coming up</div>
				${
					d.upcoming.length
						? d.upcoming.map((p) => `<a class="list-row" href="#/story/${p.slug}?tab=publish">${platformIcon(p.platform)}<div><b>${esc(p.title)}</b><div class="sub">${esc(p.brand)} · ${fmtWhen(p.scheduledAt)}</div></div>${statusPill(p.status)}</a>`).join('')
						: '<p class="muted small">Nothing scheduled. Open a brand, generate, then approve.</p>'
				}
			</div>
		</div>
		<div class="section-title" style="margin-top:8px"><h2>${icon('tv')} Brands</h2><span class="small muted">one brand = one YouTube channel + one Instagram account</span></div>
		<div class="brand-grid">
			${d.brands
				.map(
					(b) => `
				<div class="brand-card" data-open="${esc(b.id)}">
					<div class="bc-head">${brandAvatar(b, 48)}<div class="bc-name"><b>${esc(b.name)}</b><span>${esc(b.niche || '')}</span></div></div>
					<div class="row">${platChip('youtube', b.youtube.connected, b.youtube.connected ? b.youtube.title || 'YouTube' : 'Connect YouTube')}${platChip('instagram', b.instagram.connected, b.instagram.connected ? `@${b.instagram.username}` : 'Connect Instagram')}</div>
					<div class="bc-stats"><div><b>${fmtNum(b.views7)}</b><span>views 7d</span></div><div><b>${b.published}</b><span>posted</span></div><div><b>${b.scheduled}</b><span>scheduled</span></div><div><b>${b.ready}</b><span>to approve</span></div><div><b>${b.ideas}</b><span>ideas</span></div></div>
					<div class="bc-foot"><span class="small muted">${b.making ? `<span class="pulse-dot"></span> ${b.making} being made` : b.nextPost ? `Next: ${fmtWhen(b.nextPost.at)}` : 'Nothing scheduled'}</span>${generateBox(b, {compact: true})}</div>
				</div>`,
				)
				.join('')}
			<button class="brand-card add" id="addBrand2">${icon('plus')}<b>New brand</b><span>Its own YouTube, Instagram, voice and look</span></button>
		</div>`;
	$('#addBrand').addEventListener('click', newBrand);
	$('#addBrand2').addEventListener('click', newBrand);
	$$('[data-open]', v).forEach((el) => el.addEventListener('click', (e) => !e.target.closest('[data-gen]') && (location.hash = `#/brand/${el.dataset.open}`)));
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
	const v = view();
	v.innerHTML = `
		<a class="back" href="#/home">${icon('back')} Overview</a>
		<div class="brand-hero">
			${brandAvatar(b, 72)}
			<div class="bh-text"><div class="eyebrow">Brand</div><h1>${esc(b.name)}</h1><p>${esc(b.niche || '')}</p></div>
			<div class="row"><a class="btn" href="#/library?brand=${esc(b.id)}">${icon('grid')} Videos</a><a class="btn" href="#/ideas">${icon('bulb')} Ideas</a><a class="btn" href="#/channels?id=${esc(b.id)}">${icon('sliders')} Brand settings</a></div>
		</div>
		${b.dryRun ? '<div class="alert info" style="margin-bottom:14px">Dry-run mode is on: posting is simulated.</div>' : ''}
		<div class="card pad gen-card">
			<div><h2>${icon('sparkle')} Make videos for ${esc(b.name)}</h2><p class="small muted">${b.ideas ? `<b>${b.ideas}</b> ideas ready. Each video uses the best one.` : 'No ideas left: new ones are made automatically first.'} Videos are made one after another (about 10–15 minutes each), so you can queue several and leave. Then review them below and approve.</p></div>
			${generateBox(b)}
		</div>
		<div class="stats">
			${stat(fmtNum(b.views7), 'Views · 7 days', 'a2')}
			${stat(fmtNum(b.views), 'Views all-time', 'a1')}
			${stat(b.published, 'Posted', 'a3')}
			${stat(b.scheduled, 'Scheduled', 'a4')}
			${stat(b.ready, 'Ready to approve', 'yt')}
			${stat(b.ideas, 'Ideas in inbox', 'ig')}
		</div>
		<div class="split">
			<div class="card pad conn yt-c">
				<div class="section-title"><h2>${icon('youtube')} YouTube</h2>${yt.connected ? '<span class="pill done">connected</span>' : '<span class="pill draft">not connected</span>'}</div>
				${
					yt.connected
						? `<p>Channel <b>${esc(yt.channel?.title || '')}</b></p>${yt.missingScopes?.length ? '<div class="alert warn">Missing permissions: reconnect and tick every box.</div>' : ''}<div class="row"><button class="btn" id="ytConnect">${icon('refresh')} Reconnect</button><button class="btn danger" id="ytOff">Disconnect</button></div>`
						: yt.configured
							? `<p class="muted small">Sign in with the Google account that owns this brand's channel. If it asks which channel, pick this brand's one.</p><div class="row"><button class="btn primary" id="ytConnect">${icon('youtube')} Connect YouTube</button></div>`
							: `<p class="muted small">First add your Google OAuth client once in <a href="#/accounts">Connections</a>. It's shared by all brands.</p>`
				}
			</div>
			<div class="card pad conn ig-c">
				<div class="section-title"><h2>${icon('instagram')} Instagram</h2>${ig.connected ? '<span class="pill done">connected</span>' : '<span class="pill draft">not connected</span>'}</div>
				${
					ig.connected
						? `<p>Account <b>@${esc(ig.username || '')}</b> · ${ig.daysLeft != null ? `login renews automatically (${ig.daysLeft} days left)` : 'login does not expire'}</p><div class="row"><button class="btn" id="igRefresh">${icon('refresh')} Refresh</button><button class="btn danger" id="igOff">Disconnect</button></div>`
						: `<p class="muted small">Paste this brand's Instagram token (Meta app → Instagram → API setup with Instagram business login → Generate token). <a href="#/accounts">How to get one</a></p>
							<div class="row"><input class="input mono" id="igToken" placeholder="IGAA…" style="flex:1;min-width:200px"><button class="btn primary" id="igSave">${icon('instagram')} Connect</button></div>`
				}
			</div>
		</div>
		<div class="split">
			<div class="card pad">
				<div class="section-title"><h2>${icon('check')} Ready for your approval</h2><a class="small" href="#/library?brand=${esc(b.id)}">All videos →</a></div>
				${b.jobs.map((j) => jobLine(j)).join('')}
				${
					b.readyList.length
						? b.readyList.map((s) => `<a class="list-row" href="#/story/${s.slug}?tab=publish"><img class="mini" src="${s.poster || '/favicon.svg'}" alt=""><div><b>${esc(s.title)}</b><div class="sub">${fmtDur(s.duration)} · rendered ${fmtAgo(s.video?.renderedAt)}</div></div><span class="btn small-btn">Review & schedule</span></a>`).join('')
						: b.jobs.length
							? ''
							: '<p class="muted small">Nothing waiting. Click Generate above.</p>'
				}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>${icon('calendar')} Coming up</h2><span class="small muted">slots ${esc((b.slots || []).join(', '))} · ${esc(b.timezone || '')}</span></div>
				${
					b.upcomingList.length
						? b.upcomingList.map((p) => `<a class="list-row" href="#/story/${p.slug}?tab=publish">${platformIcon(p.platform)}<div><b>${esc(p.title)}</b><div class="sub">${fmtWhen(p.scheduledAt)}</div></div>${statusPill(p.status)}</a>`).join('')
						: '<p class="muted small">No posts scheduled.</p>'
				}
			</div>
		</div>
		<div class="split">
			<div class="card pad">
				<div class="section-title"><h2>${icon('chart')} Views per day</h2><span class="small muted">last 14 days</span></div>
				${viewsChart(b.daily)}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>${icon('send')} Recent posts</h2><a class="small" href="#/performance">Performance →</a></div>
				${
					b.postedList.length
						? b.postedList.map((p) => `<a class="list-row" href="#/story/${p.slug}?tab=publish">${platformIcon(p.platform)}<div><b>${esc(p.title)}</b><div class="sub">${fmtWhen(p.publishedAt)}${p.verdict ? ` · ${esc(p.verdict)}` : ''}</div></div><span class="num">${fmtNum(p.metrics?.views || 0)}</span></a>`).join('')
						: '<p class="muted small">Nothing posted yet.</p>'
				}
			</div>
		</div>
		${
			b.topIdeas.length
				? `<div class="card pad"><div class="section-title"><h2>${icon('bulb')} Next ideas in line</h2><a class="small" href="#/ideas">All ideas →</a></div>${b.topIdeas.map((i, n) => `<div class="list-row"><span class="rank">${n + 1}</span><div><b>${esc(i.title)}</b><div class="sub">${esc(i.format || '')} · “${esc(i.hook || '')}”</div></div><span class="num">${i.score || ''}</span></div>`).join('')}</div>`
				: ''
		}`;

	bindGenerate(v, [b], () => brandView([id]));
	const changed = () => (window.dispatchEvent(new Event('brands-changed')), brandView([id]));
	const body = (extra = {}) => ({brand: b.id, ...extra});
	$('#ytConnect')?.addEventListener(
		'click',
		action(async () => {
			const {url} = await api(`/api/accounts/youtube/connect?brand=${encodeURIComponent(b.id)}`);
			window.open(url, '_blank');
			toast('Approve access in the new tab, then come back here.');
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
