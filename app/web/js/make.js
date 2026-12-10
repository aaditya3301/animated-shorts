import {$, $$, JOB_LABEL, LANG, action, clearHandlers, api, confirmDialog, del, esc, fmtAgo, fmtDur, fmtElapsed, fmtNum, fmtTokens, fmtWhen, icon, on, platformIcon, post, put, state, statusPill, toast, totalIn, view} from './core.js';

// ------------------------------------------------------------------ home
export const home = async () => {
	clearHandlers(); // home() re-renders itself when a job finishes; don't stack handlers
	const d = await api('/api/dashboard');
	const v = view();
	const acc = d.accounts;
	const accBadge = (ok, label) => `<span class="pill ${ok ? 'done' : 'draft'}">${ok ? icon('check') : ''}${label}</span>`;
	v.innerHTML = `
		<div class="page-head">
			<div><h1>Home</h1><p>Generate videos, then review and schedule them.</p></div>
			<div class="row"><a class="btn" href="#/ideas">${icon('bulb')} Ideas</a><a class="btn" href="#/create">${icon('plus')} Custom video</a></div>
		</div>
		${d.alerts.map((a) => `<div class="alert warn" style="margin-bottom:10px">${icon('alert')} ${esc(a)}</div>`).join('')}
		${
			d.channels?.length
				? `<div class="card pad generate">
			<div class="gen-row">
				<label class="field"><span>Channel</span><select class="input" id="genChannel">${d.channels.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label>
				<div class="field"><span>How many videos</span><div class="stepper"><button type="button" class="btn icon" id="genMinus" aria-label="Fewer">−</button><b id="genN">1</b><button type="button" class="btn icon" id="genPlus" aria-label="More">+</button></div></div>
				<button class="btn primary lg" id="gen">${icon('film')} <span id="genLabel">Generate video</span></button>
			</div>
			<p class="small muted" id="genNote"></p>
		</div>
`
				: '<div class="card pad generate"><b>The Generate button needs a restart.</b> <span class="muted">Close the app (Ctrl+C in its window) and run <code>npm start</code> again.</span></div>'
		}
		<div class="kv kpis">
			<div><b>${d.counts.videos}</b><span>videos · ${d.counts.rendered} rendered</span></div>
			<div><b>${d.counts.ideas}</b><span>ideas in inbox</span></div>
			<div><b>${d.upcoming.length}</b><span>posts scheduled</span></div>
			<div><b>${fmtNum(d.week.views)}</b><span>views, last 7 days (${d.week.posts} posts)</span></div>
			<div><b>${fmtTokens(d.usage.today?.output || 0)}</b><span>Claude tokens written today</span></div>
		</div>
		<div class="two">
			<div class="card pad">
				<div class="section-title"><h2>${icon('check')} Ready for your approval</h2><a class="small" href="#/library">Library →</a></div>
				${
					d.needsApproval.length
						? d.needsApproval.map((s) => `<a class="list-row" href="#/story/${s.slug}?tab=publish"><img class="mini" src="${s.poster || '/favicon.svg'}" alt=""><div><b>${esc(s.title)}</b><div class="sub">${fmtDur(s.duration)} · rendered ${fmtAgo(s.video?.renderedAt)}</div></div><span class="btn small-btn">Review & schedule</span></a>`).join('')
						: '<p class="muted">Nothing waiting. Make a video or turn on Autopilot in Channels.</p>'
				}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>${icon('calendar')} Coming up</h2><a class="small" href="#/publish">Publish →</a></div>
				${
					d.upcoming.length
						? d.upcoming.map((p) => `<a class="list-row" href="#/story/${p.slug}?tab=publish">${platformIcon(p.platform)}<div><b>${esc(p.title)}</b><div class="sub">${fmtWhen(p.scheduledAt)}</div></div>${statusPill(p.status)}</a>`).join('')
						: '<p class="muted">No posts scheduled.</p>'
				}
			</div>
		</div>
		<div class="two">
			<div class="card pad">
				<div class="section-title"><h2>${icon('pulse')} Working now</h2><a class="small" href="#/activity">Activity →</a></div>
				${d.activeJobs.length ? d.activeJobs.map((j) => `<a class="list-row" href="#/job/${j.id}">${statusPill(j.status)}<div><b>${esc(j.title)}</b><div class="sub">${esc(JOB_LABEL[j.type] || j.type)} · ${esc(j.steps.find((s) => s.status === 'running')?.label || 'waiting')}</div></div></a>`).join('') : '<p class="muted">Idle.</p>'}
			</div>
			<div class="card pad">
				<div class="section-title"><h2>${icon('key')} Accounts</h2><a class="small" href="#/accounts">Manage →</a></div>
				<div class="row">${accBadge(acc.youtube.connected, acc.youtube.connected ? `YouTube · ${esc(acc.youtube.channel?.title || '')}` : 'YouTube not connected')} ${accBadge(acc.instagram.connected, acc.instagram.connected ? `Instagram · @${esc(acc.instagram.username || '')}` : 'Instagram not connected')}</div>
				${acc.dryRun ? '<p class="small muted" style="margin-top:10px">Dry-run mode: posting is simulated.</p>' : ''}
			</div>`;
	// Generate: each video takes the best idea in the inbox; new ideas are made only when it runs out.
	if (d.channels?.length) bindGenerate(d);
	on('job', (j) => ['done', 'failed', 'cancelled'].includes(j.status) && home());
};

const bindGenerate = (d) => {
	let n = 1;
	const ch = () => d.channels.find((c) => c.id === $('#genChannel').value) || d.channels[0];
	const refresh = () => {
		$('#genN').textContent = n;
		$('#genLabel').textContent = n === 1 ? 'Generate video' : `Generate ${n} videos`;
		const left = ch().inbox;
		const queued = d.queued ? ` ${d.queued} video${d.queued === 1 ? ' is' : 's are'} already being made or queued.` : '';
		$('#genNote').innerHTML = `${left ? `<b>${left}</b> idea${left === 1 ? '' : 's'} ready for ${esc(ch().name)}.` : `No ideas left for ${esc(ch().name)}: new ones are made automatically first.`} Videos are made one after another (about 10–15 minutes each), so you can queue several and leave.${queued}`;
	};
	$('#genChannel').addEventListener('change', refresh);
	$('#genMinus').addEventListener('click', () => ((n = Math.max(1, n - 1)), refresh()));
	$('#genPlus').addEventListener('click', () => ((n = Math.min(6, n + 1)), refresh()));
	$('#gen').addEventListener(
		'click',
		action(async () => {
			const jobs = await post('/api/generate', {channel: $('#genChannel').value, count: n});
			toast(`${jobs.length} video${jobs.length === 1 ? '' : 's'} queued. Check the Working now box, then review them in the Library.`);
			await home();
		}),
	);
	refresh();
};

// ------------------------------------------------------------------ library
export const library = async () => {
	const stories = await api('/api/stories');
	const v = view();
	if (!stories.length) {
		v.innerHTML = `<div class="empty-state"><img src="/favicon.svg" alt=""><h2>No videos yet</h2><p>Describe an idea and Claude writes, voices and animates a Short for you.</p><a class="btn primary lg" href="#/create">${icon('plus')} Make your first video</a></div>`;
		return;
	}
	const draw = (filter = '') => {
		const list = stories.filter((s) => !filter || `${s.title} ${s.slug} ${s.idea || ''}`.toLowerCase().includes(filter));
		$('#grid').innerHTML = list.length
			? list
					.map((s) => {
						const running = s.job ? state.jobs.find((j) => j.id === s.job) : null;
						const st = running ? running.status : s.status;
						const posted = (s.posts || []).filter((p) => !['failed', 'cancelled'].includes(p.status));
						return `<a class="tile" href="#/story/${s.slug}">
							<div class="thumb">
								${s.poster ? `<img src="${s.poster}" alt="" loading="lazy">` : `<div class="ph">${icon('film')}<span>${esc(s.title)}</span></div>`}
								<span class="st">${statusPill(st)}</span>
								${posted.length ? `<span class="posted">${posted.map((p) => platformIcon(p.platform)).join('')}</span>` : ''}
								${s.duration ? `<span class="dur">${fmtDur(s.duration)}</span>` : ''}
							</div>
							<div class="tile-title">${esc(s.title)}</div>
							<div class="tile-meta">${[LANG[s.lang], s.format, fmtAgo(s.video?.renderedAt || s.createdAt)].filter(Boolean).map(esc).join(' · ')}</div>
						</a>`;
					})
					.join('')
			: `<p class="muted">No videos match “${esc(filter)}”.</p>`;
	};
	v.innerHTML = `
		<div class="page-head">
			<div><h1>Library</h1><p>${stories.length} videos · ${stories.filter((s) => s.status === 'rendered').length} rendered</p></div>
			<a class="btn primary" href="#/create">${icon('plus')} New video</a>
		</div>
		<div class="toolbar"><input class="input" id="search" placeholder="Search videos…" type="search"></div>
		<div class="grid" id="grid"></div>`;
	draw();
	$('#search').addEventListener('input', (e) => draw(e.target.value.trim().toLowerCase()));
	on('stories', () => library());
};

// ------------------------------------------------------------------ video detail
const TABS = [
	['overview', 'Overview'],
	['script', 'Script & voice'],
	['publish', 'Publish'],
	['changes', 'Ask for changes'],
];

export const story = async ([slug], query) => {
	const s = await api(`/api/stories/${slug}`);
	if (!state.voices) state.voices = await api('/api/voices').catch(() => null);
	const tab = query.get('tab') || 'overview';
	const job = s.job ? state.jobs.find((j) => j.id === s.job) : null;
	const busy = !!job;
	const v = view();
	v.innerHTML = `
		<a class="back" href="#/library">${icon('back')} Library</a>
		<div class="detail">
			<div class="player">
				${s.video ? `<video src="${s.video.url}" controls playsinline preload="metadata" ${s.poster ? `poster="${s.poster}"` : ''}></video>` : `<div class="thumb"><div class="ph">${icon('film')}<span>${s.hasCode ? 'Not rendered yet' : 'Not animated yet'}</span></div></div>`}
				<div class="row" style="margin-top:12px">
					${s.video ? `<a class="btn" href="${s.video.url}" download="${s.slug}.mp4">${icon('download')} Download</a>` : ''}
					<button class="btn" data-act="reveal">${icon('folder')} Files</button>
					<button class="btn" data-act="studio">${icon('external')} Studio</button>
				</div>
			</div>
			<div>
				<div class="row" style="justify-content:space-between"><h1>${esc(s.title)}</h1>${statusPill(job ? job.status : s.status)}</div>
				<div class="facts">
					<span><b>${fmtDur(s.duration)}</b> long</span><span><b>${s.scenes}</b> scenes</span><span>${esc(LANG[s.lang] || s.lang || '–')}</span>
					<span>voice <b>${esc(s.voiceLabel || s.voice?.name || '–')}</b></span>${s.format ? `<span>${esc(s.format)}</span>` : ''}<span>theme <b>${esc(s.storyMeta.theme)}</b></span>
				</div>
				${busy ? `<div class="alert info" style="margin-top:14px"><a href="#/job/${job.id}">${esc(JOB_LABEL[job.type])} in progress — view live progress →</a></div>` : ''}
				<div class="tabs">${TABS.map(([id, label]) => `<a class="${id === tab ? 'active' : ''}" href="#/story/${slug}?tab=${id}">${label}</a>`).join('')}</div>
				<div id="tab"></div>
			</div>
		</div>`;

	const T = $('#tab');
	if (tab === 'overview') overviewTab(T, s, busy);
	if (tab === 'script') scriptTab(T, s, busy);
	if (tab === 'publish') await publishTab(T, s);
	if (tab === 'changes') changesTab(T, s, busy);

	$$('[data-act]', v).forEach((b) =>
		b.addEventListener(
			'click',
			action(async () => {
				const act = b.dataset.act;
				if (act === 'delete') {
					if (!(await confirmDialog(`Delete “${s.title}”?`, 'This removes its script, animation code, audio and rendered video. It cannot be undone.'))) return;
					await del(`/api/stories/${slug}`);
					toast('Video deleted');
					location.hash = '#/library';
				} else if (act === 'reveal') await post(`/api/stories/${slug}/reveal`);
				else if (act === 'studio') {
					const {url} = await post('/api/studio');
					toast('Opening Remotion Studio (it can take ~20 s to start)…');
					setTimeout(() => window.open(`${url}/${slug}`, '_blank'), 2500);
				} else if (['render', 'stills', 'revoice'].includes(act)) {
					const j = await post(`/api/stories/${slug}/${act}`);
					location.hash = `#/job/${j.id}`;
				}
			}),
		),
	);
	on('job', (j) => j.slug === slug && !['running', 'queued'].includes(j.status) && story([slug], query));
	on('posts', () => tab === 'publish' && story([slug], query));
};

const overviewTab = (T, s, busy) => {
	const qa = s.qa;
	const lint = s.lint;
	T.innerHTML = `
		<div class="actions">
			<button class="btn ${s.status === 'rendered' ? '' : 'primary'}" data-act="render" ${busy || !s.hasCode ? 'disabled' : ''}>${icon('film')} ${s.video ? 'Re-render' : 'Render'}</button>
			<button class="btn" data-act="stills" ${busy || !s.hasCode ? 'disabled' : ''}>${icon('image')} Preview frames</button>
			<button class="btn" data-act="revoice" ${busy || !s.hasCode ? 'disabled' : ''}>${icon('mic')} Re-record voice</button>
			<button class="btn danger" data-act="delete" ${busy ? 'disabled' : ''}>${icon('trash')} Delete</button>
		</div>
		<div class="stack">
			<div class="card pad">
				<div class="section-title"><h2>Look</h2><span class="small muted">changes apply on the next render</span></div>
				<form id="style" class="form-grid">
					<label class="field"><span>Theme</span><select class="input" name="theme">${['paper', 'mint', 'night'].map((t) => `<option ${t === s.storyMeta.theme ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
					<label class="field"><span>Captions</span><select class="input" name="captionStyle">${['', 'karaoke', 'story', 'highlight', 'keyword'].map((t) => `<option value="${t}" ${t === s.storyMeta.captionStyle ? 'selected' : ''}>${t || 'theme default'}</option>`).join('')}</select></label>
					<label class="field" style="grid-column:1/-1"><span>On-screen hook (first 3 s, 3–7 words)</span><input class="input" name="hookText" maxlength="60" value="${esc(s.storyMeta.hookText)}"></label>
					${voiceField(s)}
					<div class="row end" style="grid-column:1/-1"><button class="btn">${icon('check')} Save look</button></div>
				</form>
			</div>
			${
				qa
					? `<div class="card pad"><div class="section-title"><h2>Quality check</h2><span class="small muted">${fmtAgo(qa.at)}</span></div>
					<div class="checks">${qa.checks.map((c) => `<div class="check"><span class="${c.level === 'ok' ? 'ok' : c.level === 'error' ? 'no' : 'opt'}">${icon(c.level === 'ok' ? 'check' : 'alert')}</span><div><div>${esc(c.id)}</div><div class="small muted">${esc(c.msg)}</div></div><span></span></div>`).join('')}</div>
					${qa.sheetUrl ? `<details style="margin-top:12px"><summary class="small">Contact sheet (1 frame per second)</summary><img class="sheet" src="${qa.sheetUrl}" alt=""></details>` : ''}</div>`
					: ''
			}
			${
				lint
					? `<div class="card pad"><div class="section-title"><h2>Script check</h2><span class="small muted">${lint.stats.words || 0} words · hook ${lint.stats.hookWords || '–'} words${lint.stats.hookLandsAt ? ` · lands at ${lint.stats.hookLandsAt}s` : ''}${lint.stats.wordsPerSecond ? ` · ${lint.stats.wordsPerSecond} w/s` : ''}</span></div>
					${[...lint.errors.map((e) => `<div class="lint err">${icon('x')} ${esc(e.msg)}</div>`), ...lint.warnings.map((w) => `<div class="lint warn">${icon('alert')} ${esc(w.msg)}</div>`)].join('') || `<div class="lint ok">${icon('check')} No problems found.</div>`}</div>`
					: ''
			}
			${s.stills ? `<div class="card pad"><div class="section-title"><h2>Preview frames</h2><span class="small muted">one frame per scene</span></div><img class="sheet" src="${s.stills}" alt=""></div>` : ''}
			<div class="card pad">
				<div class="section-title"><h2>Claude usage</h2><span class="small muted">all jobs on this video</span></div>
				<div class="kv"><div><b>${fmtTokens(s.usage.output)}</b><span>tokens written</span></div><div><b>${fmtTokens(totalIn(s.usage))}</b><span>tokens read</span></div><div><b>${s.usageLog.length}</b><span>Claude calls</span></div><div><b>$${s.usage.costUsd.toFixed(2)}</b><span>API-price equivalent</span></div></div>
			</div>
		</div>`;
	$('#style').addEventListener(
		'submit',
		action(async (e) => {
			e.preventDefault();
			const f = Object.fromEntries(new FormData(e.target));
			const r = await put(`/api/stories/${s.slug}/style`, f);
			toast(f.voice && f.voice !== s.voice?.name ? 'Voice changed: click Re-render to record it' : r.note || 'Saved');
		}),
	);
	let audio = null;
	$('#playStoryVoice')?.addEventListener(
		'click',
		action(async () => {
			const {url} = await post('/api/voices/sample', {voice: $('#storyVoice').value});
			audio?.pause();
			audio = new Audio(url);
			await audio.play();
		}),
	);
};

const voiceField = (s) => {
	const list = state.voices?.[String(s.lang || '').startsWith('hi') ? 'hi' : 'en'];
	if (!list) return '';
	const cur = s.voice?.name || '';
	const opts = [...(cur && !list.some((o) => o.id === cur) ? [{id: cur, label: s.voiceLabel || cur}] : []), ...list];
	return `<label class="field" style="grid-column:1/-1"><span>Voice <small>(a new voice is recorded on the next render)</small></span><div class="voice-row"><select class="input" name="voice" id="storyVoice">${opts.map((o) => `<option value="${esc(o.id)}" ${o.id === cur ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select><button type="button" class="btn icon" id="playStoryVoice" title="Hear this voice">${icon('volume')}</button></div></label>`;
};

const scriptTab = (T, s, busy) => {
	const hooks = s.storyMeta.hooks || [];
	T.innerHTML = `
		${hooks.length ? `<div class="card pad" style="margin-bottom:14px"><div class="section-title"><h2>Hook batch</h2><span class="small muted">#1 is used · the rest are ready for trial variants</span></div>${hooks.map((h, i) => `<div class="hook ${i === 0 ? 'win' : ''}"><span class="n">${i + 1}</span><div><div>${esc(h.text)}</div><div class="sub">${esc(h.formula || '')}${h.score != null ? ` · score ${esc(h.score)}` : ''}</div></div></div>`).join('')}</div>` : ''}
		<div class="card pad">
			<div class="section-title"><h2>Script</h2><span class="small muted">record any line in your own voice — it replaces the AI voice for that scene</span></div>
			<div class="scenes">${s.script
				.map(
					(sc, i) => `<div class="scene"><span class="n">${i + 1}</span><div><div class="say">${esc(sc.say)}</div><div class="vis">${esc(sc.visual || '')}</div>
						<div class="row rec" data-scene="${esc(sc.id)}" style="margin-top:8px">
							${s.recordings[sc.id] ? `<audio controls src="${s.recordings[sc.id]}"></audio><button class="btn small-btn" data-del="${esc(sc.id)}">${icon('trash')} Use AI voice</button>` : ''}
							<button class="btn small-btn" data-rec="${esc(sc.id)}" ${busy ? 'disabled' : ''}>${icon('record')} ${s.recordings[sc.id] ? 'Re-record' : 'Record my voice'}</button>
						</div></div></div>`,
				)
				.join('')}</div>
			${Object.keys(s.recordings).length ? `<div class="row end" style="margin-top:12px"><button class="btn primary" data-act="render" ${busy ? 'disabled' : ''}>${icon('film')} Re-render with my voice</button></div>` : ''}
		</div>`;
	let rec = null;
	$$('[data-rec]', T).forEach((b) =>
		b.addEventListener('click', async () => {
			const scene = b.dataset.rec;
			if (rec) {
				rec.stop();
				return;
			}
			try {
				const stream = await navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}});
				const chunks = [];
				rec = new MediaRecorder(stream);
				rec.ondataavailable = (e) => chunks.push(e.data);
				rec.onstop = action(async () => {
					stream.getTracks().forEach((t) => t.stop());
					rec = null;
					const blob = new Blob(chunks, {type: chunks[0]?.type || 'audio/webm'});
					await api(`/api/stories/${s.slug}/record/${scene}`, {method: 'POST', body: blob});
					toast('Saved. Re-render to use it.');
					story([s.slug], new URLSearchParams('tab=script'));
				});
				rec.start();
				b.innerHTML = `${icon('stop')} Stop recording`;
				b.classList.add('danger');
			} catch (e) {
				toast(`Microphone: ${e.message}`, 'err');
			}
		}),
	);
	$$('[data-del]', T).forEach((b) =>
		b.addEventListener(
			'click',
			action(async () => {
				await del(`/api/stories/${s.slug}/record/${b.dataset.del}`);
				story([s.slug], new URLSearchParams('tab=script'));
			}),
		),
	);
};

const toLocalInput = (ms) => {
	const d = new Date(ms - new Date().getTimezoneOffset() * 60000);
	return d.toISOString().slice(0, 16);
};

const publishTab = async (T, s) => {
	const pkg = s.package || {};
	const yt = pkg.youtube || {};
	const ig = pkg.instagram || {};
	const acc = await api('/api/accounts');
	const active = s.posts.filter((p) => !['failed', 'cancelled'].includes(p.status));
	T.innerHTML = `
		${s.posts.length ? `<div class="card" style="margin-bottom:14px">${s.posts.map((p) => postRow(p)).join('')}</div>` : ''}
		${!s.video ? '<div class="alert warn">Render the video before scheduling it.</div>' : ''}
		<form id="pub" class="card pad stack">
			<div class="section-title"><h2>${icon('send')} Approve & schedule</h2>${acc.dryRun ? '<span class="pill draft">dry run</span>' : ''}</div>
			<div class="two-col">
				<div class="stack">
					<label class="check-row"><input type="checkbox" name="youtube" ${active.some((p) => p.platform === 'youtube') ? 'disabled' : 'checked'}> ${platformIcon('youtube')} YouTube Shorts ${acc.youtube.connected ? `<span class="small muted">· ${esc(acc.youtube.channel?.title || '')}</span>` : '<span class="small warn-text">· not connected</span>'}</label>
					<label class="field"><span>Title <small>(search phrase, ≤ 60 chars ideal)</small></span><input class="input" name="yt_title" maxlength="100" value="${esc(yt.title || s.title)}"></label>
					<label class="field"><span>Description</span><textarea class="input" name="yt_description" rows="4">${esc(yt.description || '')}</textarea></label>
					<label class="field"><span>First comment</span><input class="input" name="yt_firstComment" value="${esc(yt.firstComment || '')}"></label>
				</div>
				<div class="stack">
					<label class="check-row"><input type="checkbox" name="instagram" ${active.some((p) => p.platform === 'instagram') ? 'disabled' : 'checked'}> ${platformIcon('instagram')} Instagram Reels ${acc.instagram.connected ? `<span class="small muted">· @${esc(acc.instagram.username || '')}</span>` : '<span class="small warn-text">· not connected</span>'}</label>
					<label class="field"><span>Caption <small>(line 1 = search phrase)</small></span><textarea class="input" name="ig_caption" rows="5">${esc(ig.caption || '')}</textarea></label>
					<label class="field"><span>Trial reel <small>(shown to non-followers first)</small></span>
						<select class="input" name="ig_trial"><option value="">Off — post to everyone</option><option value="MANUAL" ${ig.trial === 'MANUAL' ? 'selected' : ''}>Trial, I share it manually</option><option value="SS_PERFORMANCE" ${ig.trial === 'SS_PERFORMANCE' ? 'selected' : ''}>Trial, auto-share if it performs</option></select></label>
				</div>
			</div>
			<div class="row">
				<label class="field" style="flex:1"><span>When</span><select class="input" name="when"><option value="next">Next free slot</option><option value="now">Now</option><option value="custom">Pick a time…</option></select></label>
				<label class="field" style="flex:1" id="customWrap" hidden><span>Date & time</span><input class="input" type="datetime-local" name="at" value="${toLocalInput(Date.now() + 3600000)}"></label>
			</div>
			<div class="row end"><button class="btn" type="button" id="savePkg">${icon('check')} Save text only</button><button class="btn primary lg" ${s.video ? '' : 'disabled'}>${icon('send')} Approve & schedule</button></div>
		</form>`;
	const form = $('#pub');
	form.when.addEventListener('change', () => ($('#customWrap').hidden = form.when.value !== 'custom'));
	const collect = () => {
		const f = new FormData(form);
		return {
			youtube: {...yt, title: f.get('yt_title'), description: f.get('yt_description'), firstComment: f.get('yt_firstComment')},
			instagram: {...ig, caption: f.get('ig_caption'), trial: f.get('ig_trial') || null},
		};
	};
	$('#savePkg').addEventListener(
		'click',
		action(async () => {
			await put(`/api/stories/${s.slug}/package`, collect());
			toast('Saved');
		}),
	);
	form.addEventListener(
		'submit',
		action(async (e) => {
			e.preventDefault();
			const meta = collect();
			await put(`/api/stories/${s.slug}/package`, meta);
			const platforms = ['youtube', 'instagram'].filter((p) => form[p].checked && !form[p].disabled);
			const when = form.when.value === 'custom' ? new Date(form.at.value).getTime() : form.when.value;
			const r = await post(`/api/stories/${s.slug}/schedule`, {platforms, when, meta});
			toast(r.length ? `Scheduled ${r.length} post(s)` : 'Already scheduled');
			story([s.slug], new URLSearchParams('tab=publish'));
		}),
	);
	bindPostRows(T, () => story([s.slug], new URLSearchParams('tab=publish')));
};

export const postRow = (p) => `
	<div class="post-row">
		${platformIcon(p.platform)}
		<div style="min-width:0"><div class="t">${esc(p.title)}</div><div class="sub">${p.publishedAt ? `published ${fmtWhen(p.publishedAt)}` : fmtWhen(p.scheduledAt)}${p.trial ? ' · trial reel' : ''}${p.error ? ` · <span class="warn-text">${esc(p.error)}</span>` : ''}${p.progress && p.status === 'uploading' ? ` · ${p.progress}%` : ''}</div></div>
		${statusPill(p.status)}
		<div class="row">${p.url ? `<a class="btn small-btn" href="${esc(p.url)}" target="_blank">${icon('external')}</a>` : ''}${p.status === 'scheduled' ? `<button class="btn small-btn" data-cancel="${p.id}">Cancel</button>` : ''}${p.status === 'failed' ? `<button class="btn small-btn" data-retry="${p.id}">Retry</button>` : ''}</div>
	</div>`;

export const bindPostRows = (root, refresh) => {
	$$('[data-cancel]', root).forEach((b) => b.addEventListener('click', action(async () => (await post(`/api/posts/${b.dataset.cancel}/cancel`), refresh()))));
	$$('[data-retry]', root).forEach((b) => b.addEventListener('click', action(async () => (await post(`/api/posts/${b.dataset.retry}/retry`), refresh()))));
};

const changesTab = (T, s, busy) => {
	T.innerHTML = `
		<div class="card pad">
			<div class="section-title"><h2>${icon('wand')} Ask for changes</h2><span class="small muted">Claude Sonnet edits the script or animation, then it re-renders</span></div>
			<form id="revise" class="stack">
				<textarea class="input" name="feedback" placeholder="e.g. Make the hook faster, use the 3rd hook from the batch, switch to the night theme, and add a phone ringing in scene 2." ${busy ? 'disabled' : ''}></textarea>
				<div class="chips">${['Use hook #2 from the batch', 'Add a re-hook at 5–8 s', 'Make the ending loop back to the hook', 'More camera punch-ins on key words', 'Make the character more expressive'].map((c) => `<button type="button" class="chip" data-chip="${esc(c)}">${esc(c)}</button>`).join('')}</div>
				<div class="row end"><button class="btn primary" ${busy ? 'disabled' : ''}>${icon('sparkle')} Apply changes</button></div>
			</form>
		</div>
		${s.jobs.length ? `<div class="card" style="margin-top:14px"><div class="jobs">${s.jobs.map(jobRow).join('')}</div></div>` : ''}`;
	const f = $('#revise');
	$$('[data-chip]', T).forEach((c) => c.addEventListener('click', () => (f.feedback.value = (f.feedback.value ? f.feedback.value + '\n' : '') + c.dataset.chip)));
	f.addEventListener(
		'submit',
		action(async (e) => {
			e.preventDefault();
			const j = await post(`/api/stories/${s.slug}/revise`, {feedback: f.feedback.value});
			location.hash = `#/job/${j.id}`;
		}),
	);
};

// ------------------------------------------------------------------ create
const IDEAS = [
	'Why you feel more tired after a long sleep on weekends',
	'A student discovers the Pomodoro trick the night before exams',
	'How a ₹10 daily saving becomes a lot of money (compound interest, simply)',
	'Myth: we only use 10% of our brain',
	'Nobody wanted the first shopping cart — how it started',
];
const FORMATS = [
	['story', 'Story'],
	['origin', 'Origin story'],
	['life-hack', 'Life hack'],
	['explainer', 'Explainer'],
	['myth-vs-fact', 'Myth vs fact'],
	['list', 'List'],
	['experiment', 'I tried it'],
	['build', 'Build something'],
];

export const create = async (_, query) => {
	const [voices, settings, channels, refs] = await Promise.all([state.voices || api('/api/voices'), api('/api/settings'), api('/api/channels'), api('/api/references')]);
	state.voices = voices;
	const def = settings.config.voice;
	const pre = {idea: query.get('idea') || '', format: query.get('format') || '', reference: query.get('reference') || '', ideaId: query.get('ideaId') || '', title: query.get('title') || '', channel: query.get('channel') || channels[0].id};
	const ch = channels.find((c) => c.id === pre.channel) || channels[0];
	const v = view();
	v.innerHTML = `
		<div class="page-head"><div><h1>New video</h1><p>Describe an idea. Claude Sonnet researches hooks, writes and animates; your PC records the voice and renders it.</p></div></div>
		<div class="create">
			<form class="card pad" id="createForm">
				<div class="form-grid">
					<label class="field"><span>Channel</span><select class="input" name="channel">${channels.map((c) => `<option value="${c.id}" ${c.id === ch.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
					<label class="field"><span>Reference <small>(optional, from Discover)</small></span><select class="input" name="reference"><option value="">None</option>${refs.filter((r) => r.breakdown).map((r) => `<option value="${r.id}" ${r.id === pre.reference ? 'selected' : ''}>${esc((r.title || r.id).slice(0, 60))}</option>`).join('')}</select></label>
				</div>
				<label class="field">
					<span>What's the video about?</span>
					<textarea class="input" name="idea" rows="4" required minlength="8" maxlength="3000" placeholder="e.g. A guy keeps hitting snooze until he learns the 5-second rule">${esc(pre.idea)}</textarea>
					<div class="chips">${IDEAS.map((i) => `<button type="button" class="chip" data-idea="${esc(i)}">${esc(i)}</button>`).join('')}</div>
				</label>
				<div class="field"><span>Format</span><div class="seg">${FORMATS.map(([val, l]) => `<label><input type="radio" name="format" value="${val}" ${val === (pre.format || ch.formats?.[0] || 'story') ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></div>
				<div class="form-grid">
					<div class="field"><span>Language</span><div class="seg"><label><input type="radio" name="lang" value="en" ${ch.language !== 'hi' ? 'checked' : ''}><span>English</span></label><label><input type="radio" name="lang" value="hi" ${ch.language === 'hi' ? 'checked' : ''}><span>Hindi / Hinglish</span></label></div></div>
					<div class="field"><span>Length</span><div class="seg">${[30, 45, 60].map((n) => `<label><input type="radio" name="seconds" value="${n}" ${n === 45 ? 'checked' : ''}><span>${n} s</span></label>`).join('')}</div></div>
				</div>
				<div class="form-grid">
					<label class="field"><span>Voice</span><div class="voice-row"><select class="input" name="voice" id="voiceSel"></select><button type="button" class="btn icon" id="playVoice" title="Hear this voice">${icon('volume')}</button></div></label>
					<label class="field"><span>Main character <small>(optional)</small></span><input class="input" name="character" maxlength="30" placeholder="e.g. Ravi"></label>
				</div>
				<input type="hidden" name="ideaId" value="${esc(pre.ideaId)}"><input type="hidden" name="title" value="${esc(pre.title)}">
				<div class="row end"><span class="small muted">Takes about 5–15 minutes. You can leave this page.</span><button class="btn primary lg" id="go">${icon('sparkle')} Generate video</button></div>
			</form>
			<aside class="card pad side-note">
				<h3>What happens</h3>
				<ol>
					<li><b>Hooks + script:</b> 10 hooks across proven formulas, ranked; the best one becomes a 3-layer hook (voice + on-screen text + first frame).</li>
					<li><b>Check:</b> automatic lint for AI-isms, bait, hook length, re-hook and pacing — Claude fixes what fails.</li>
					<li><b>Voice:</b> ElevenLabs when connected, otherwise local Kokoro / edge-tts, with word timings.</li>
					<li><b>Animate:</b> Claude writes the scenes with your channel's theme, cast and camera, then checks preview frames.</li>
					<li><b>Render + QA:</b> 1080×1920 MP4 at −14 LUFS, frozen-frame and loudness checks.</li>
				</ol>
				<p>Then approve it on the Publish tab. All writing runs on <b>Sonnet</b>.</p>
			</aside>
		</div>`;
	const form = $('#createForm');
	const sel = $('#voiceSel');
	const fillVoices = () => {
		const lang = form.lang.value;
		const preferred = ch.voice?.name && ch.language === lang ? ch.voice.name : def[lang]?.name;
		sel.innerHTML = voices[lang].map((vo) => `<option value="${vo.id}" ${vo.id === preferred ? 'selected' : ''}>${esc(vo.label)}</option>`).join('');
	};
	fillVoices();
	$$('input[name=lang]', form).forEach((r) => r.addEventListener('change', fillVoices));
	$$('[data-idea]', form).forEach((c) => c.addEventListener('click', () => (form.idea.value = c.dataset.idea)));
	let audio = null;
	$('#playVoice').addEventListener(
		'click',
		action(async () => {
			const {url} = await post('/api/voices/sample', {voice: sel.value});
			audio?.pause();
			audio = new Audio(url);
			await audio.play();
		}),
	);
	form.addEventListener(
		'submit',
		action(async (e) => {
			e.preventDefault();
			const j = await post('/api/videos', Object.fromEntries(new FormData(form)));
			location.hash = `#/job/${j.id}`;
		}),
	);
};

// ------------------------------------------------------------------ activity + job
export const jobRow = (j) => `
	<a class="job-row" href="#/job/${j.id}">
		<span>${statusPill(j.status)}</span>
		<div style="min-width:0"><div class="t">${esc(j.title)}</div><div class="sub">${esc(JOB_LABEL[j.type] || j.type)} · ${fmtAgo(j.createdAt)}</div></div>
		<span class="sub hide-sm">${j.usage ? `${fmtTokens(j.usage.output)} tokens out` : ''}</span>
		<span class="sub hide-sm">${fmtElapsed(j.startedAt, j.endedAt)}</span>
	</a>`;

export const activity = async () => {
	state.jobs = await api('/api/jobs');
	const usage = await api('/api/usage');
	const v = view();
	const draw = () => ($('#jobs').innerHTML = state.jobs.length ? state.jobs.map(jobRow).join('') : '<p class="muted" style="padding:20px">No jobs yet.</p>');
	v.innerHTML = `
		<div class="page-head"><div><h1>Activity</h1><p>Every generation, revision, render and research job. Jobs run one at a time.</p></div></div>
		<div class="kv kpis">
			<div><b>${usage.videosCreated}</b><span>videos generated</span></div>
			<div><b>${fmtTokens(usage.output)}</b><span>tokens written by Claude</span></div>
			<div><b>${fmtTokens(totalIn(usage))}</b><span>tokens read by Claude</span></div>
			<div><b>$${(usage.costUsd || 0).toFixed(2)}</b><span>API-price equivalent</span></div>
		</div>
		<div class="card"><div class="jobs" id="jobs"></div></div>`;
	draw();
	on('job', draw);
};

const logClass = (l) => (/\] (── )/.test(l) ? 'head' : /\] Claude[: ]/.test(l) ? 'claude' : /\] → /.test(l) ? 'tool' : /(Error|error|failed|\s!\s|✗)/.test(l) ? 'err' : '');
const logHtml = (l) => `<div class="${logClass(l)}">${esc(l)}</div>`;

export const jobView = async ([id]) => {
	const j = await api(`/api/jobs/${id}`);
	const stepHtml = (job) =>
		job.steps
			.map((s) => {
				const ic = s.status === 'done' ? icon('check') : s.status === 'failed' ? icon('x') : s.status === 'running' ? '<span class="spinner"></span>' : '';
				return `<div class="step ${s.status}"><span class="ic">${ic}</span>${esc(s.label)} ${s.startedAt ? `<span class="time">${fmtElapsed(s.startedAt, s.endedAt)}</span>` : ''}</div>`;
			})
			.join('');
	const link = (job) => (job.slug ? `<a class="btn" href="#/story/${job.slug}">Open video</a>` : job.type === 'ideas' || job.type === 'research' ? `<a class="btn" href="#/ideas">Open ideas</a>` : job.type === 'discover' ? `<a class="btn" href="#/discover?d=${job.output?.discovery || ''}">Open results</a>` : job.type === 'breakdown' ? `<a class="btn" href="#/discover">Open references</a>` : '');
	const head = (job) => `
		<div class="row" style="justify-content:space-between">
			<div><div class="small muted">${esc(JOB_LABEL[job.type] || job.type)} · started ${fmtAgo(job.startedAt || job.createdAt)}</div><h1 style="margin-top:4px">${esc(job.title)}</h1></div>
			<div class="row">${statusPill(job.status)}${job.status === 'running' || job.status === 'queued' ? `<button class="btn danger" id="cancel">${icon('stop')} Cancel</button>` : ''}${link(job)}</div>
		</div>
		<div class="steps">${stepHtml(job)}</div>
		${job.status === 'failed' ? `<div class="alert">${esc(job.error || 'Failed')}</div>` : ''}
		${job.status === 'done' ? `<div class="alert ok">Done in ${fmtElapsed(job.startedAt, job.endedAt)}${job.usage ? ` · Claude wrote ${fmtTokens(job.usage.output)} tokens and read ${fmtTokens(totalIn(job.usage))}` : ''}.</div>` : ''}`;
	const v = view();
	v.innerHTML = `
		<a class="back" href="#/activity">${icon('back')} Activity</a>
		<div id="jobHead">${head(j)}</div>
		<div class="section-title" style="margin-top:18px"><h2>Live log</h2><label class="small muted row"><input type="checkbox" id="follow" checked> follow</label></div>
		<div class="log" id="log">${j.log.map(logHtml).join('')}</div>`;
	const logEl = $('#log');
	logEl.scrollTop = logEl.scrollHeight;
	const bindCancel = () =>
		$('#cancel')?.addEventListener('click', async () => {
			if (!(await confirmDialog('Cancel this job?', 'Work finished so far is kept. You can re-run it later.', 'Cancel job'))) return;
			await post(`/api/jobs/${id}/cancel`);
		});
	bindCancel();
	let last = j;
	const tick = setInterval(() => {
		if (!document.body.contains(logEl)) return clearInterval(tick);
		if (last.status === 'running') {
			$('#jobHead').innerHTML = head(last);
			bindCancel();
		}
	}, 1000);
	on('job', (nj) => {
		if (nj.id !== id) return;
		last = nj;
		$('#jobHead').innerHTML = head(nj);
		bindCancel();
	});
	on('log', ({id: jid, line}) => {
		if (jid !== id) return;
		logEl.insertAdjacentHTML('beforeend', logHtml(line));
		if ($('#follow').checked) logEl.scrollTop = logEl.scrollHeight;
	});
};
