import {$, $$, action, api, confirmDialog, del, esc, fmtAgo, fmtNum, fmtWhen, icon, on, platformIcon, post, put, state, statusPill, toast, view} from './core.js';
import {bindPostRows, postRow} from './make.js';

const channelSelect = (channels, current) => `<select class="input" id="chanSel" style="max-width:240px">${channels.map((c) => `<option value="${c.id}" ${c.id === current ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;

// ------------------------------------------------------------------ ideas
export const ideasView = async (_, query) => {
	const channels = await api('/api/channels');
	const current = query.get('channel') || state.brand || channels[0].id;
	const ch = channels.find((c) => c.id === current) || channels[0];
	const [list, research] = await Promise.all([api(`/api/ideas?channel=${ch.id}`), api(`/api/channels/${ch.id}/research`)]);
	const inbox = list.filter((i) => i.status === 'inbox');
	const v = view();
	const bar = (k, val) => `<span class="small muted">${k} ${val ?? '–'}</span><span class="score"><i style="width:${(Number(val) || 0) * 10}%"></i></span>`;
	v.innerHTML = `
		<div class="page-head">
			<div><h1>Ideas</h1><p>Research your audience, then let Sonnet fill the inbox with scored, hook-tested ideas.</p></div>
			<div class="row">${state.brand ? '' : channelSelect(channels, ch.id)}<button class="btn" id="research">${icon('users')} ${research.markdown ? 'Refresh' : 'Run'} audience research</button><button class="btn primary" id="gen">${icon('sparkle')} Generate 12 ideas</button></div>
		</div>
		${research.markdown ? `<details class="card pad" style="margin-bottom:16px"><summary><b>Audience research</b> <span class="small muted">· the 8 lists + scored problems Claude uses for every script</span></summary><pre class="md">${esc(research.markdown)}</pre></details>` : '<div class="alert info" style="margin-bottom:16px">Tip: run audience research once per channel — scripts built on real audience problems and phrases perform far better than generic ones.</div>'}
		<div class="section-title"><h2>Inbox (${inbox.length})</h2></div>
		<div class="idea-grid">
			${
				inbox
					.map(
						(i) => `<div class="card pad idea">
				<div class="row" style="justify-content:space-between"><span class="pill queued">${esc(i.format)}</span><span class="small muted">${esc(i.pillar || '')}</span></div>
				<h3>${esc(i.title)}</h3>
				<p class="hookline">“${esc(i.hook)}”</p>
				<p class="small muted">${esc(i.hookFormula || '')}${i.hookText ? ` · on screen: <b>${esc(i.hookText)}</b>` : ''}</p>
				<p class="small">${esc(i.idea)}</p>
				<div class="scores">${bar('CTR', i.scores?.ctr)}${bar('Ret', i.scores?.retention)}${bar('Payoff', i.scores?.payoff)}${bar('Wow', i.scores?.wow)}</div>
				<div class="row end"><button class="btn small-btn" data-archive="${i.id}">${icon('x')} Archive</button><a class="btn small-btn primary" href="#/create?idea=${encodeURIComponent(`${i.title}. ${i.idea} Suggested hook: "${i.hook}" (${i.hookFormula}).`)}&format=${encodeURIComponent(i.format)}&ideaId=${i.id}&title=${encodeURIComponent(i.title)}&channel=${ch.id}">${icon('film')} Make video</a></div>
			</div>`,
					)
					.join('') || '<p class="muted">Empty. Generate some ideas.</p>'
			}
		</div>
		${list.filter((i) => i.status !== 'inbox').length ? `<details style="margin-top:20px"><summary class="small">Used / archived (${list.filter((i) => i.status !== 'inbox').length})</summary><div class="card" style="margin-top:10px">${list.filter((i) => i.status !== 'inbox').map((i) => `<div class="post-row"><span>${statusPill(i.status)}</span><div><div class="t">${esc(i.title)}</div><div class="sub">${esc(i.hook)}</div></div>${i.slug ? `<a class="btn small-btn" href="#/story/${i.slug}">Open</a>` : `<button class="btn small-btn" data-restore="${i.id}">Restore</button>`}</div>`).join('')}</div></details>` : ''}`;
	$('#chanSel')?.addEventListener('change', (e) => (location.hash = `#/ideas?channel=${e.target.value}`));
	$('#gen').addEventListener('click', action(async () => (location.hash = `#/job/${(await post('/api/ideas/generate', {channel: ch.id, count: 12})).id}`)));
	$('#research').addEventListener('click', action(async () => (location.hash = `#/job/${(await post(`/api/channels/${ch.id}/research`)).id}`)));
	$$('[data-archive]').forEach((b) => b.addEventListener('click', action(async () => (await put(`/api/ideas/${b.dataset.archive}`, {status: 'archived'}), ideasView(_, query)))));
	$$('[data-restore]').forEach((b) => b.addEventListener('click', action(async () => (await put(`/api/ideas/${b.dataset.restore}`, {status: 'inbox'}), ideasView(_, query)))));
};

// ------------------------------------------------------------------ discover
export const discoverView = async (_, query) => {
	const [past, refs, channels] = await Promise.all([api('/api/discover'), api('/api/references'), api('/api/channels')]);
	const pick = query.get('d') || past[0]?.id;
	const d = pick ? await api(`/api/discover/${pick}`).catch(() => null) : null;
	const v = view();
	v.innerHTML = `
		<div class="page-head"><div><h1>Discover</h1><p>Find Shorts that massively out-performed their channel, then break down <i>why</i> — reuse the mechanic, never the content.</p></div></div>
		<div class="two">
			<form class="card pad stack" id="search">
				<h2>${icon('search')} Find outliers</h2>
				<label class="field"><span>Hashtags / keywords</span><input class="input" name="query" placeholder="studytips productivity lifehacks" required></label>
				<div class="row end"><span class="small muted">Reads public YouTube Shorts via yt-dlp · 1–3 min</span><button class="btn primary">${icon('search')} Search</button></div>
				${past.length ? `<div class="small muted">Past searches: ${past.slice(0, 8).map((p) => `<a href="#/discover?d=${p.id}">${esc(p.query)}</a> (${p.outliers}/${p.count})`).join(' · ')}</div>` : ''}
			</form>
			<form class="card pad stack" id="ref">
				<h2>${icon('link')} Break down a Short</h2>
				<label class="field"><span>YouTube Shorts link</span><input class="input" name="url" placeholder="https://www.youtube.com/shorts/…" required></label>
				<div class="row end"><span class="small muted">Download → transcript → Sonnet breakdown</span><button class="btn primary">${icon('wand')} Break down</button></div>
			</form>
		</div>
		${
			d
				? `<div class="section-title" style="margin-top:8px"><h2>Results for “${esc(d.query)}”</h2><span class="small muted">${d.items.length} Shorts · ranked by views per subscriber · ${fmtAgo(d.at)}</span></div>
			<div class="card"><table class="table">
				<thead><tr><th></th><th>Short</th><th>Views</th><th>Subs</th><th>Views/sub</th><th>Views/day</th><th></th></tr></thead>
				<tbody>${d.items
					.slice(0, 60)
					.map(
						(it) => `<tr class="${it.outlier ? 'hot' : ''}">
					<td><img class="yt-thumb" src="${esc(it.thumb)}" alt="" loading="lazy"></td>
					<td><a href="${esc(it.url)}" target="_blank"><b>${esc(it.title)}</b></a><div class="sub">${esc(it.channel)} · ${it.duration}s · ${it.ageDays ?? '?'} days old</div></td>
					<td>${fmtNum(it.views)}</td><td>${fmtNum(it.subs)}</td>
					<td>${it.outlier ? `<span class="pill done">${it.viewsPerSub}×</span>` : `${it.viewsPerSub}×`}</td><td>${fmtNum(it.viewsPerDay)}</td>
					<td><button class="btn small-btn" data-bd="${esc(it.url)}">${icon('wand')} Break down</button></td>
				</tr>`,
					)
					.join('')}</tbody></table></div>`
				: ''
		}
		<div class="section-title" style="margin-top:24px"><h2>References (${refs.length})</h2><span class="small muted">breakdowns you can build on</span></div>
		<div class="idea-grid">${
			refs
				.map((r) => {
					const b = r.breakdown;
					return `<div class="card pad idea">
				${r.sheet ? `<img class="ref-sheet" src="${r.sheet}" alt="">` : ''}
				<h3>${esc(r.title || r.id)}</h3>
				<p class="small muted">${esc(r.channel || '')} · ${fmtNum(r.views)} views · ${fmtNum(r.subs)} subs</p>
				${
					b
						? `<p class="hookline">“${esc(b.hookLine)}”</p><p class="small"><b>${esc(b.hookFormula)}</b> · ${esc(b.format)} · ${b.wordsPerSecond ?? '?'} w/s${b.rehookAt ? ` · re-hook ${b.rehookAt}s` : ''}</p>
					<p class="small"><b>Mechanic:</b> ${esc(b.mechanic)}</p>
					<details><summary class="small">Why it worked · beats · ideas</summary><ul class="small">${(b.whyItWorked || []).map((w) => `<li>${esc(w)}</li>`).join('')}</ul><ol class="small">${(b.beats || []).map((x) => `<li>${esc(x.t)}s — ${esc(x.what)}</li>`).join('')}</ol><p class="small"><b>Ideas for us:</b></p><ul class="small">${(b.adaptIdeas || []).map((x) => `<li><a href="#/create?idea=${encodeURIComponent(x)}&reference=${r.id}&format=${encodeURIComponent(b.format || '')}">${esc(x)}</a></li>`).join('')}</ul></details>
					<div class="row end"><button class="btn small-btn" data-ideas="${r.id}">${icon('bulb')} Ideas from this</button><a class="btn small-btn primary" href="#/create?reference=${r.id}&format=${encodeURIComponent(b.format || '')}">${icon('film')} Make one like this</a></div>`
						: '<p class="small muted">Breakdown pending or failed.</p>'
				}
			</div>`;
				})
				.join('') || '<p class="muted">No references yet. Break down an outlier above.</p>'
		}</div>`;
	$('#search').addEventListener('submit', action(async (e) => (e.preventDefault(), (location.hash = `#/job/${(await post('/api/discover', {query: e.target.query.value})).id}`))));
	$('#ref').addEventListener('submit', action(async (e) => (e.preventDefault(), (location.hash = `#/job/${(await post('/api/references', {url: e.target.url.value})).id}`))));
	$$('[data-bd]').forEach((b) => b.addEventListener('click', action(async () => (location.hash = `#/job/${(await post('/api/references', {url: b.dataset.bd})).id}`))));
	$$('[data-ideas]').forEach((b) => b.addEventListener('click', action(async () => (location.hash = `#/job/${(await post('/api/ideas/generate', {channel: state.brand || channels[0].id, count: 8, references: [b.dataset.ideas]})).id}`))));
};

// ------------------------------------------------------------------ publish (queue + calendar)
export const publishView = async () => {
	const [allPosts, allStories, acc] = await Promise.all([api('/api/posts'), api('/api/stories'), api('/api/accounts')]);
	const brand = state.brand;
	const postsList = allPosts.filter((p) => !brand || (p.channel || 'main') === brand);
	const stories = allStories.filter((s) => !brand || s.channel === brand);
	const ba = acc.brands.find((x) => x.id === brand) || acc.brands[0] || {};
	const scheduledSlugs = new Set(postsList.filter((p) => !['failed', 'cancelled'].includes(p.status)).map((p) => p.slug));
	const waiting = stories.filter((s) => s.status === 'rendered' && !scheduledSlugs.has(s.slug));
	const upcoming = postsList.filter((p) => ['scheduled', 'uploading', 'publishing', 'queued-on-platform'].includes(p.status)).sort((a, b) => a.scheduledAt - b.scheduledAt);
	const done = postsList.filter((p) => ['published', 'failed', 'cancelled'].includes(p.status)).sort((a, b) => (b.publishedAt || b.scheduledAt) - (a.publishedAt || a.scheduledAt));
	const byDay = {};
	for (const p of upcoming) (byDay[new Date(p.scheduledAt).toDateString()] ||= []).push(p);
	const v = view();
	v.innerHTML = `
		<div class="page-head"><div><h1>Publish</h1><p>Approve, schedule and track posts. YouTube posts are uploaded right away and released by YouTube at the slot time; Instagram posts go out at the slot time while this app is running.</p></div></div>
		${!ba.youtube?.connected || !ba.instagram?.connected ? `<div class="alert warn" style="margin-bottom:14px">${icon('key')} ${!ba.youtube?.connected && !ba.instagram?.connected ? 'YouTube and Instagram are' : !ba.youtube?.connected ? 'YouTube is' : 'Instagram is'} not connected for this brand. Connect on its <a href="#/brand/${encodeURIComponent(ba.id || 'main')}">Dashboard</a>.${acc.dryRun ? ' (Dry-run is on, so you can test the flow now.)' : ''}</div>` : ''}
		<div class="section-title"><h2>Waiting for approval (${waiting.length})</h2></div>
		<div class="card" style="margin-bottom:18px">${waiting.map((s) => `<a class="post-row" href="#/story/${s.slug}?tab=publish"><img class="mini" src="${s.poster || '/favicon.svg'}" alt=""><div><div class="t">${esc(s.title)}</div><div class="sub">rendered ${fmtAgo(s.video?.renderedAt)}</div></div><span></span><span class="btn small-btn primary">Review & schedule</span></a>`).join('') || '<p class="muted" style="padding:16px">Nothing waiting.</p>'}</div>
		<div class="section-title"><h2>${icon('calendar')} Upcoming</h2></div>
		${Object.entries(byDay).map(([day, ps]) => `<div class="day"><div class="day-h">${esc(fmtWhen(ps[0].scheduledAt).split(' ').slice(0, -1).join(' ') || day)}</div><div class="card">${ps.map(postRow).join('')}</div></div>`).join('') || '<div class="card"><p class="muted" style="padding:16px">No upcoming posts.</p></div>'}
		<div class="section-title" style="margin-top:20px"><h2>History</h2></div>
		<div class="card">${done.slice(0, 40).map(postRow).join('') || '<p class="muted" style="padding:16px">Nothing posted yet.</p>'}</div>`;
	bindPostRows(v, () => publishView());
	on('posts', () => publishView());
};

// ------------------------------------------------------------------ performance
const metric = (m, b, key, fmt = fmtNum, higherIsBetter = true) => {
	const val = m?.[key];
	if (val == null) return '<td class="muted">–</td>';
	const base = b?.[key];
	const cls = base == null ? '' : (higherIsBetter ? val >= base * 1.15 : val <= base * 0.85) ? 'up' : (higherIsBetter ? val <= base * 0.85 : val >= base * 1.15) ? 'down' : '';
	return `<td class="${cls}" title="${base != null ? `your usual: ${fmt(base)}` : ''}">${fmt(val)}</td>`;
};

export const performanceView = async () => {
	const brand = state.brand || 'main';
	const [all, health, dms] = await Promise.all([api('/api/performance'), api(`/api/account-health?brand=${encodeURIComponent(brand)}`).catch(() => ({})), api('/api/dm-log').catch(() => [])]);
	const list = all.filter((x) => ((x.post || x).channel || 'main') === brand);
	const v = view();
	const pct = (x) => `${Math.round(x)}%`;
	v.innerHTML = `
		<div class="page-head"><div><h1>Performance</h1><p>Every post vs your own baseline (median of your last 10). Flops get a diagnosis and a one-click fix that becomes a trial Reel / new Short.</p></div><button class="btn" id="sync">${icon('refresh')} Sync now</button></div>
		${health?.nonFollowerShare != null ? `<div class="alert ${health.note ? 'warn' : 'ok'}" style="margin-bottom:14px">Instagram non-follower reach (14 days): <b>${Math.round(health.nonFollowerShare * 100)}%</b>${health.note ? ` — ${esc(health.note)}` : ''}</div>` : ''}
		<div class="card"><table class="table perf">
			<thead><tr><th></th><th>Post</th><th>Views</th><th>Avg viewed</th><th>Skip / 3-s hold</th><th>Shares</th><th>Saves / subs</th><th>Verdict</th></tr></thead>
			<tbody>${
				list
					.map((p) => {
						const m = p.metrics;
						const b = p.diagnosis?.baseline;
						const d = p.diagnosis || {};
						return `<tr>
					<td>${platformIcon(p.platform)}</td>
					<td><a href="#/story/${p.slug}"><b>${esc(p.title)}</b></a><div class="sub">${p.publishedAt ? fmtWhen(p.publishedAt) : `releases ${fmtWhen(p.scheduledAt)}`}${p.trial ? ' · trial' : ''}${p.lastSync ? ` · synced ${fmtAgo(p.lastSync)}` : ''}</div></td>
					${metric(m, b, 'views')}
					${metric(m, b, 'avgViewPct', pct)}
					${p.platform === 'instagram' ? metric(m, b, 'skipRate', pct, false) : metric(m, b, 'hold3s', pct)}
					${metric(m, b, 'shares')}
					${p.platform === 'instagram' ? metric(m, b, 'saves') : metric(m, b, 'subscribersGained')}
					<td>${statusPill(d.verdict || 'no-data')}</td>
				</tr>
				${(d.findings || []).length ? `<tr class="findings"><td></td><td colspan="7">${d.findings.map((f) => `<div><b>${esc(f.check)}</b> — ${esc(f.signal)} → ${esc(f.action)}</div>`).join('')}${d.findings.some((f) => f.check !== 'winner') ? `<button class="btn small-btn primary" data-fix="${p.id}" style="margin-top:8px">${icon('wand')} Make a fixed version</button>` : ''}${d.findings.some((f) => f.check === 'winner') ? `<a class="btn small-btn" style="margin-top:8px" href="#/ideas">${icon('bulb')} More like this</a>` : ''}</td></tr>` : ''}`;
					})
					.join('') || '<tr><td colspan="8" class="muted" style="padding:20px">No published posts yet.</td></tr>'
			}</tbody></table></div>
		<div class="section-title" style="margin-top:24px"><h2>${icon('send')} Comment → DM log</h2><span class="small muted">enable per channel in Channels</span></div>
		<div class="card">${dms.slice(0, 30).map((d) => `<div class="post-row"><span>${statusPill(d.status === 'sent' ? 'done' : 'failed')}</span><div><div class="t">@${esc(d.username)} · “${esc(d.keyword)}”</div><div class="sub">${esc(d.slug)} · ${fmtAgo(d.at)}${d.error ? ` · ${esc(d.error)}` : ''}</div></div></div>`).join('') || '<p class="muted" style="padding:16px">No DMs sent yet.</p>'}</div>`;
	$('#sync').addEventListener('click', action(async () => (toast(`Synced ${(await post('/api/performance/sync')).synced} post(s)`), performanceView())));
	$$('[data-fix]').forEach((b) => b.addEventListener('click', action(async () => (location.hash = `#/job/${(await post(`/api/posts/${b.dataset.fix}/fix`)).id}`))));
	void confirmDialog;
	void del;
};
