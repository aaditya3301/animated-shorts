// Animated Shorts — front-end. Plain ES modules, hash routing, server-sent events.

// ------------------------------------------------------------------ icons (simple 24px strokes)
const ICONS = {
	grid: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
	plus: '<path d="M12 5v14M5 12h14"/>',
	pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
	sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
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
};
const icon = (name) =>
	`<i data-icon="${name}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg></i>`;
const paintIcons = (root = document) => root.querySelectorAll('i[data-icon]:empty').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));

// ------------------------------------------------------------------ helpers
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
const view = $('#view');

const api = async (path, opts = {}) => {
	const res = await fetch(path, {
		method: opts.method || 'GET',
		headers: opts.body ? {'content-type': 'application/json'} : {},
		body: opts.body ? JSON.stringify(opts.body) : undefined,
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
	return data;
};

const toast = (msg, kind = '') => {
	const el = document.createElement('div');
	el.className = `toast ${kind}`;
	el.textContent = msg;
	$('#toasts').append(el);
	setTimeout(() => el.remove(), 4200);
};

const confirmDialog = (title, body, okLabel = 'Delete') =>
	new Promise((resolve) => {
		const d = $('#confirm');
		$('#confirmTitle').textContent = title;
		$('#confirmBody').textContent = body;
		$('#confirmOk').textContent = okLabel;
		d.returnValue = '';
		d.onclose = () => resolve(d.returnValue === 'ok');
		d.showModal();
	});

const fmtDur = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
const fmtAgo = (ms) => {
	if (!ms) return '';
	const s = (Date.now() - ms) / 1000;
	if (s < 60) return 'just now';
	if (s < 3600) return `${Math.floor(s / 60)} min ago`;
	if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
	return new Date(ms).toLocaleDateString(undefined, {day: 'numeric', month: 'short'});
};
const fmtElapsed = (a, b) => {
	if (!a) return '';
	const s = Math.max(0, Math.round(((b || Date.now()) - a) / 1000));
	return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
};
const fmtTokens = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(n || 0));
const totalIn = (u) => (u ? (u.input || 0) + (u.cacheRead || 0) + (u.cacheWrite || 0) : 0);
const LANG = {'en-us': 'English', 'en-gb': 'English (UK)', hi: 'Hindi'};
const STATUS = {rendered: 'Rendered', outdated: 'Needs re-render', ready: 'Ready to render', draft: 'Draft', empty: 'Empty', running: 'Working', queued: 'Queued', done: 'Done', failed: 'Failed', cancelled: 'Cancelled'};
const statusPill = (s) => `<span class="pill ${s}">${s === 'running' ? '<span class="spinner"></span>' : ''}${STATUS[s] || s}</span>`;
const JOB_LABEL = {create: 'New video', revise: 'Revision', render: 'Render', revoice: 'Re-voice', stills: 'Preview'};

// ------------------------------------------------------------------ state + live events
const state = {jobs: [], logs: new Map(), voices: null};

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
			if (j.status === 'done') toast(`${JOB_LABEL[j.type]} finished: ${j.title}`);
			if (j.status === 'failed') toast(`${JOB_LABEL[j.type]} failed: ${j.error || ''}`, 'err');
		}
		onJobEvent?.(j);
	});
	es.addEventListener('log', (e) => {
		const {id, line} = JSON.parse(e.data);
		onLogEvent?.(id, line);
	});
	es.addEventListener('stories', () => onStoriesEvent?.());
};
let onJobEvent = null;
let onLogEvent = null;
let onStoriesEvent = null;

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

// ------------------------------------------------------------------ views

const views = {};

views.library = async () => {
	const stories = await api('/api/stories');
	const draw = (filter = '') => {
		const list = stories.filter((s) => !filter || `${s.title} ${s.slug} ${s.idea || ''}`.toLowerCase().includes(filter));
		$('#grid').innerHTML = list.length
			? list
					.map((s) => {
						const running = s.job ? state.jobs.find((j) => j.id === s.job) : null;
						const st = running ? running.status : s.status;
						return `<a class="tile" href="#/story/${s.slug}">
						<div class="thumb">
							${s.poster ? `<img src="${s.poster}" alt="" loading="lazy">` : `<div class="ph">${icon('film')}<span>${esc(s.title)}</span></div>`}
							<span class="st">${statusPill(st)}</span>
							${s.duration ? `<span class="dur">${fmtDur(s.duration)}</span>` : ''}
						</div>
						<div class="tile-title">${esc(s.title)}</div>
						<div class="tile-meta">${[LANG[s.lang], s.format, fmtAgo(s.video?.renderedAt || s.createdAt)].filter(Boolean).map(esc).join(' · ')}</div>
					</a>`;
					})
					.join('')
			: `<p class="muted">No videos match “${esc(filter)}”.</p>`;
	};

	if (!stories.length) {
		view.innerHTML = `<div class="empty-state">
			<img src="/favicon.svg" alt="">
			<h2>No videos yet</h2>
			<p>Describe an idea and Claude writes, voices and animates a Short for you.</p>
			<a class="btn primary lg" href="#/create">${icon('plus')} Make your first video</a>
		</div>`;
		return;
	}
	const rendered = stories.filter((s) => s.status === 'rendered').length;
	view.innerHTML = `
		<div class="page-head">
			<div><h1>Library</h1><p>${stories.length} video${stories.length > 1 ? 's' : ''} · ${rendered} rendered</p></div>
			<a class="btn primary" href="#/create">${icon('plus')} New video</a>
		</div>
		<div class="toolbar"><input class="input" id="search" placeholder="Search videos…" type="search"></div>
		<div class="grid" id="grid"></div>`;
	draw();
	$('#search').addEventListener('input', (e) => draw(e.target.value.trim().toLowerCase()));
	onStoriesEvent = () => route();
	onJobEvent = (j) => {
		if (j.status !== 'running') return;
		draw($('#search')?.value.trim().toLowerCase() || '');
	};
};

views.story = async ([slug]) => {
	const s = await api(`/api/stories/${slug}`);
	const job = s.job ? state.jobs.find((j) => j.id === s.job) : null;
	const busy = !!job;
	const usageIn = totalIn(s.usage);
	view.innerHTML = `
		<a class="back" href="#/library">${icon('back')} Library</a>
		<div class="detail">
			<div class="player">
				${s.video ? `<video src="${s.video.url}" controls playsinline preload="metadata" ${s.poster ? `poster="${s.poster}"` : ''}></video>` : `<div class="thumb"><div class="ph">${icon('film')}<span>${s.hasCode ? 'Not rendered yet' : 'Not animated yet'}</span></div></div>`}
			</div>
			<div>
				<div class="row" style="justify-content:space-between">
					<h1>${esc(s.title)}</h1>
					${statusPill(job ? job.status : s.status)}
				</div>
				<div class="facts">
					<span><b>${fmtDur(s.duration)}</b> long</span>
					<span><b>${s.scenes}</b> scenes</span>
					<span>${esc(LANG[s.lang] || s.lang || '–')}</span>
					<span>voice <b>${esc(s.voice?.name || '–')}</b></span>
					${s.format ? `<span>${esc(s.format)}</span>` : ''}
					<span class="mono small">${esc(s.slug)}</span>
				</div>
				${s.idea ? `<p class="muted" style="margin-top:10px">“${esc(s.idea)}”</p>` : ''}
				${busy ? `<div class="alert" style="margin-top:16px;background:var(--info-soft);color:var(--info)"><a href="#/job/${job.id}">${esc(JOB_LABEL[job.type])} in progress — view live progress →</a></div>` : ''}
				<div class="actions">
					${s.video ? `<a class="btn" href="${s.video.url}" download="${s.slug}.mp4">${icon('download')} Download</a>` : ''}
					<button class="btn ${s.status === 'rendered' ? '' : 'primary'}" data-act="render" ${busy || !s.hasCode ? 'disabled' : ''}>${icon('film')} ${s.video ? 'Re-render' : 'Render'}</button>
					<button class="btn" data-act="stills" ${busy || !s.hasCode ? 'disabled' : ''}>${icon('image')} Preview frames</button>
					<button class="btn" data-act="revoice" ${busy || !s.hasCode ? 'disabled' : ''}>${icon('mic')} Re-record voice</button>
					<button class="btn" data-act="studio">${icon('external')} Open in Studio</button>
					<button class="btn" data-act="reveal">${icon('folder')} Show files</button>
					<button class="btn danger" data-act="delete" ${busy ? 'disabled' : ''}>${icon('trash')} Delete</button>
				</div>
				<div class="stack">
					<div class="card pad">
						<div class="section-title"><h2>${icon('wand')} Ask for changes</h2><span class="small muted">Claude Sonnet edits the script or animation, then it re-renders</span></div>
						<form id="revise" class="stack">
							<textarea class="input" name="feedback" placeholder="e.g. Make the hook faster, change the voice to a male one, and add a phone ringing in scene 2." ${busy ? 'disabled' : ''}></textarea>
							<div class="row end"><button class="btn primary" ${busy ? 'disabled' : ''}>${icon('sparkle')} Apply changes</button></div>
						</form>
					</div>
					${s.stills ? `<div class="card pad"><div class="section-title"><h2>Preview frames</h2><span class="small muted">one frame per scene</span></div><img class="sheet" src="${s.stills}" alt="Preview frames"></div>` : ''}
					<div class="card pad">
						<div class="section-title"><h2>Script</h2><span class="small muted">src/stories/${esc(s.slug)}/story.json</span></div>
						<div class="scenes">
							${s.script.map((sc, i) => `<div class="scene"><span class="n">${i + 1}</span><div><div class="say">${esc(sc.say)}</div><div class="vis">${esc(sc.visual || '')}</div></div></div>`).join('') || '<p class="muted">No script yet.</p>'}
						</div>
					</div>
					<div class="card pad">
						<div class="section-title"><h2>Claude usage</h2><span class="small muted">all jobs on this video</span></div>
						<div class="kv">
							<div><b>${fmtTokens(s.usage.output)}</b><span>tokens written</span></div>
							<div><b>${fmtTokens(usageIn)}</b><span>tokens read</span></div>
							<div><b>${s.usageLog.length}</b><span>Claude calls</span></div>
							<div><b>$${s.usage.costUsd.toFixed(2)}</b><span>API-price equivalent</span></div>
						</div>
					</div>
					${s.jobs.length ? `<div class="card"><div class="jobs">${s.jobs.map(jobRow).join('')}</div></div>` : ''}
				</div>
			</div>
		</div>`;

	view.querySelectorAll('[data-act]').forEach((b) =>
		b.addEventListener('click', async () => {
			const act = b.dataset.act;
			try {
				if (act === 'delete') {
					if (!(await confirmDialog(`Delete “${s.title}”?`, 'This removes its script, animation code, audio and rendered video. It cannot be undone.'))) return;
					await api(`/api/stories/${slug}`, {method: 'DELETE'});
					toast('Video deleted');
					location.hash = '#/library';
				} else if (act === 'reveal') {
					await api(`/api/stories/${slug}/reveal`, {method: 'POST'});
				} else if (act === 'studio') {
					const {url} = await api('/api/studio', {method: 'POST'});
					toast('Opening Remotion Studio (it can take ~20 s to start)…');
					setTimeout(() => window.open(`${url}/${slug}`, '_blank'), 2500);
				} else {
					const j = await api(`/api/stories/${slug}/${act}`, {method: 'POST', body: {}});
					location.hash = `#/job/${j.id}`;
				}
			} catch (e) {
				toast(e.message, 'err');
			}
		}),
	);
	$('#revise').addEventListener('submit', async (e) => {
		e.preventDefault();
		const feedback = new FormData(e.target).get('feedback');
		try {
			const j = await api(`/api/stories/${slug}/revise`, {method: 'POST', body: {feedback}});
			location.hash = `#/job/${j.id}`;
		} catch (err) {
			toast(err.message, 'err');
		}
	});
	onStoriesEvent = null;
	onJobEvent = (j) => {
		if (j.slug === slug && j.status !== 'running' && j.status !== 'queued') route();
	};
};

const IDEAS = [
	'Why you feel more tired after a long sleep on weekends',
	'A student discovers the Pomodoro trick the night before exams',
	'How a ₹10 daily saving becomes a lot of money (compound interest, simply)',
	'Myth: we only use 10% of our brain',
	'Build a 3-step morning routine that actually sticks',
];

views.create = async () => {
	const [voices, settings] = await Promise.all([state.voices || api('/api/voices'), api('/api/settings')]);
	state.voices = voices;
	const def = settings.config.voice;
	view.innerHTML = `
		<div class="page-head"><div><h1>New video</h1><p>Describe an idea. Claude Sonnet writes the script and animation; your PC records the voice and renders it.</p></div></div>
		<div class="create">
			<form class="card pad" id="createForm">
				<label class="field">
					<span>What's the video about?</span>
					<textarea class="input" name="idea" rows="4" required minlength="8" maxlength="2000" placeholder="e.g. A guy keeps hitting snooze until he learns the 5-second rule"></textarea>
					<div class="chips">${IDEAS.map((i) => `<button type="button" class="chip" data-idea="${esc(i)}">${esc(i)}</button>`).join('')}</div>
				</label>
				<div class="field">
					<span>Format</span>
					<div class="seg">
						${[['story', 'Story'], ['life-hack', 'Life hack'], ['explainer', 'Explainer'], ['build', 'Build something'], ['myth-vs-fact', 'Myth vs fact']].map(([v, l], i) => `<label><input type="radio" name="format" value="${v}" ${i === 0 ? 'checked' : ''}><span>${l}</span></label>`).join('')}
					</div>
				</div>
				<div class="form-grid">
					<div class="field">
						<span>Language</span>
						<div class="seg">
							<label><input type="radio" name="lang" value="en" checked><span>English</span></label>
							<label><input type="radio" name="lang" value="hi"><span>Hindi / Hinglish</span></label>
						</div>
					</div>
					<div class="field">
						<span>Length</span>
						<div class="seg">
							${[30, 45, 60].map((n) => `<label><input type="radio" name="seconds" value="${n}" ${n === 45 ? 'checked' : ''}><span>${n} s</span></label>`).join('')}
						</div>
					</div>
				</div>
				<div class="form-grid">
					<label class="field">
						<span>Voice</span>
						<div class="voice-row">
							<select class="input" name="voice" id="voiceSel"></select>
							<button type="button" class="btn icon" id="playVoice" title="Hear this voice">${icon('volume')}</button>
						</div>
					</label>
					<label class="field">
						<span>Main character <small>(optional)</small></span>
						<input class="input" name="character" maxlength="30" placeholder="e.g. Ravi">
					</label>
				</div>
				<div class="row end">
					<span class="small muted">Takes about 5–10 minutes. You can leave this page.</span>
					<button class="btn primary lg" id="go">${icon('sparkle')} Generate video</button>
				</div>
			</form>
			<aside class="card pad side-note">
				<h3>What happens</h3>
				<ol>
					<li><b>Script:</b> Claude writes the scenes and the visual notes.</li>
					<li><b>Voice:</b> recorded locally (Kokoro or edge-tts), with word timings.</li>
					<li><b>Animate:</b> Claude writes the animation code and checks preview frames.</li>
					<li><b>Render:</b> Remotion renders a 1080×1920 MP4 at −14 LUFS.</li>
				</ol>
				<p>Everything Claude does runs on <b>Sonnet</b> through your Claude Code login, so it counts toward your plan's usage. A video typically uses ~20–40k written tokens.</p>
			</aside>
		</div>`;

	const form = $('#createForm');
	const sel = $('#voiceSel');
	const fillVoices = () => {
		const lang = form.lang.value;
		const preferred = def[lang]?.name;
		sel.innerHTML = voices[lang].map((v) => `<option value="${v.id}" ${v.id === preferred ? 'selected' : ''}>${esc(v.label)}</option>`).join('');
	};
	fillVoices();
	form.querySelectorAll('input[name=lang]').forEach((r) => r.addEventListener('change', fillVoices));
	form.querySelectorAll('[data-idea]').forEach((c) => c.addEventListener('click', () => (form.idea.value = c.dataset.idea)));

	let audio = null;
	$('#playVoice').addEventListener('click', async (e) => {
		const btn = e.currentTarget;
		btn.disabled = true;
		try {
			const {url} = await api('/api/voices/sample', {method: 'POST', body: {voice: sel.value}});
			audio?.pause();
			audio = new Audio(url);
			await audio.play();
		} catch (err) {
			toast(err.message, 'err');
		} finally {
			btn.disabled = false;
		}
	});

	form.addEventListener('submit', async (e) => {
		e.preventDefault();
		const data = Object.fromEntries(new FormData(form));
		$('#go').disabled = true;
		try {
			const j = await api('/api/videos', {method: 'POST', body: data});
			location.hash = `#/job/${j.id}`;
		} catch (err) {
			toast(err.message, 'err');
			$('#go').disabled = false;
		}
	});
	onStoriesEvent = null;
	onJobEvent = null;
};

const jobRow = (j) => `
	<a class="job-row" href="#/job/${j.id}">
		<span>${statusPill(j.status)}</span>
		<div style="min-width:0"><div class="t">${esc(j.title)}</div><div class="sub">${esc(JOB_LABEL[j.type] || j.type)} · ${fmtAgo(j.createdAt)}</div></div>
		<span class="sub hide-sm">${j.usage ? `${fmtTokens(j.usage.output)} tokens out` : ''}</span>
		<span class="sub hide-sm">${fmtElapsed(j.startedAt, j.endedAt)}</span>
	</a>`;

views.activity = async () => {
	await refreshJobs();
	const usage = await api('/api/usage');
	const draw = () => {
		$('#jobs').innerHTML = state.jobs.length ? state.jobs.map(jobRow).join('') : '<p class="muted" style="padding:20px">No jobs yet.</p>';
	};
	view.innerHTML = `
		<div class="page-head"><div><h1>Activity</h1><p>Every generation, revision and render. Jobs run one at a time.</p></div></div>
		<div class="kv" style="margin-bottom:18px">
			<div><b>${usage.videosCreated}</b><span>videos generated</span></div>
			<div><b>${fmtTokens(usage.output)}</b><span>tokens written by Claude</span></div>
			<div><b>${fmtTokens(totalIn(usage))}</b><span>tokens read by Claude</span></div>
			<div><b>$${(usage.costUsd || 0).toFixed(2)}</b><span>API-price equivalent</span></div>
		</div>
		<div class="card"><div class="jobs" id="jobs"></div></div>`;
	draw();
	onJobEvent = draw;
	onStoriesEvent = null;
};

const logClass = (l) => (/\] (── )/.test(l) ? 'head' : /\] Claude[: ]/.test(l) ? 'claude' : /\] → /.test(l) ? 'tool' : /(Error|error|failed|\s!\s)/.test(l) ? 'err' : '');
const logHtml = (l) => `<div class="${logClass(l)}">${esc(l)}</div>`;

views.job = async ([id]) => {
	const j = await api(`/api/jobs/${id}`);
	const stepHtml = (job) =>
		job.steps
			.map((s) => {
				const ic = s.status === 'done' ? icon('check') : s.status === 'failed' ? icon('x') : s.status === 'running' ? '<span class="spinner"></span>' : '';
				const t = s.startedAt ? `<span class="time">${fmtElapsed(s.startedAt, s.endedAt)}</span>` : '';
				return `<div class="step ${s.status}"><span class="ic">${ic}</span>${esc(s.label)} ${t}</div>`;
			})
			.join('');
	const head = (job) => `
		<div class="row" style="justify-content:space-between">
			<div><div class="small muted">${esc(JOB_LABEL[job.type] || job.type)} · started ${fmtAgo(job.startedAt || job.createdAt)}</div><h1 style="margin-top:4px">${esc(job.title)}</h1></div>
			<div class="row">
				${statusPill(job.status)}
				${job.status === 'running' || job.status === 'queued' ? `<button class="btn danger" id="cancel">${icon('stop')} Cancel</button>` : ''}
				${job.slug ? `<a class="btn" href="#/story/${job.slug}">Open video</a>` : ''}
			</div>
		</div>
		<div class="steps">${stepHtml(job)}</div>
		${job.status === 'failed' ? `<div class="alert">${esc(job.error || 'Failed')}</div>` : ''}
		${job.status === 'done' ? `<div class="alert ok">Done in ${fmtElapsed(job.startedAt, job.endedAt)}${job.usage ? ` · Claude wrote ${fmtTokens(job.usage.output)} tokens and read ${fmtTokens(totalIn(job.usage))}` : ''}.</div>` : ''}`;

	view.innerHTML = `
		<a class="back" href="#/activity">${icon('back')} Activity</a>
		<div id="jobHead">${head(j)}</div>
		<div class="section-title" style="margin-top:18px"><h2>Live log</h2><label class="small muted row"><input type="checkbox" id="follow" checked> follow</label></div>
		<div class="log" id="log">${j.log.map(logHtml).join('')}</div>`;
	const logEl = $('#log');
	logEl.scrollTop = logEl.scrollHeight;
	const bindCancel = () =>
		$('#cancel')?.addEventListener('click', async () => {
			if (!(await confirmDialog('Cancel this job?', 'Work finished so far is kept. You can re-run it later.', 'Cancel job'))) return;
			await api(`/api/jobs/${id}/cancel`, {method: 'POST'});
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
	onJobEvent = (nj) => {
		if (nj.id !== id) return;
		last = nj;
		$('#jobHead').innerHTML = head(nj);
		bindCancel();
	};
	onLogEvent = (jid, line) => {
		if (jid !== id) return;
		logEl.insertAdjacentHTML('beforeend', logHtml(line));
		if ($('#follow').checked) logEl.scrollTop = logEl.scrollHeight;
	};
	onStoriesEvent = null;
};

views.settings = async () => {
	const [{checks}, {config}, voices, usage] = await Promise.all([api('/api/system'), api('/api/settings'), state.voices || api('/api/voices'), api('/api/usage')]);
	state.voices = voices;
	const opt = (lang, cur) => voices[lang].map((v) => `<option value="${v.id}" ${v.id === cur ? 'selected' : ''}>${esc(v.label)}</option>`).join('');
	view.innerHTML = `
		<div class="page-head"><div><h1>Settings</h1><p>Saved to <span class="mono">shorts.config.local.json</span> (not committed).</p></div></div>
		<div class="settings">
			<div class="stack">
				<div class="card pad">
					<div class="section-title"><h2>System</h2><button class="btn" id="recheck">${icon('refresh')} Re-check</button></div>
					<div class="checks">
						${checks
							.map(
								(c) => `<div class="check">
							<span class="${c.ok ? 'ok' : c.required ? 'no' : 'opt'}">${icon(c.ok ? 'check' : 'x')}</span>
							<div><div>${esc(c.label)}</div>${c.ok ? `<div class="small muted">${esc(c.detail)}</div>` : `<div class="small muted">Fix: <code>${esc(c.fix)}</code></div>`}</div>
							<span class="small muted">${c.required ? '' : 'optional'}</span>
						</div>`,
							)
							.join('')}
					</div>
				</div>
				<div class="card pad">
					<div class="section-title"><h2>Claude</h2></div>
					<p class="muted" style="margin-bottom:12px">All writing steps run headless through your Claude Code login, on <b>Claude Sonnet</b> only. Tool access is limited to reading and editing this repo, plus typecheck and preview commands.</p>
					<div class="kv">
						<div><b>Sonnet</b><span>model (fixed)</span></div>
						<div><b>${fmtTokens(usage.output)}</b><span>tokens written</span></div>
						<div><b>${fmtTokens(totalIn(usage))}</b><span>tokens read</span></div>
						<div><b>${usage.videosCreated}</b><span>videos generated</span></div>
					</div>
				</div>
			</div>
			<form class="card pad stack" id="settingsForm">
				<div class="section-title"><h2>Defaults</h2></div>
				<div class="form-grid">
					<label class="field"><span>English voice</span><select class="input" name="en_name">${opt('en', config.voice.en.name)}</select></label>
					<label class="field"><span>Speed</span><input class="input" type="number" name="en_speed" min="0.7" max="1.4" step="0.05" value="${config.voice.en.speed}"></label>
					<label class="field"><span>Hindi voice</span><select class="input" name="hi_name">${opt('hi', config.voice.hi.name)}</select></label>
					<label class="field"><span>Speed</span><input class="input" type="number" name="hi_speed" min="0.7" max="1.4" step="0.05" value="${config.voice.hi.speed}"></label>
				</div>
				<div class="section-title" style="margin-top:6px"><h2>Rendering</h2></div>
				<div class="form-grid">
					<label class="field"><span>Parallel frames</span><input class="input" type="number" name="concurrency" min="0" max="16" value="${config.render.concurrency}"><small>0 = automatic</small></label>
					<label class="field"><span>Quality (CRF)</span><input class="input" type="number" name="crf" min="12" max="30" value="${config.render.crf}"><small>Lower is better quality, bigger file. 18 is a good default.</small></label>
				</div>
				<div class="section-title" style="margin-top:6px"><h2>Caption timing (whisper.cpp)</h2></div>
				<label class="field"><span>whisper-cli path</span><input class="input mono" name="whisper_bin" value="${esc(config.whisper.bin)}"></label>
				<label class="field"><span>Model file (.bin)</span><input class="input mono" name="whisper_model" value="${esc(config.whisper.model)}"></label>
				<label class="field"><span>Claude Code CLI</span><input class="input mono" name="claude_bin" value="${esc(config.claude.bin)}"><small>Command or full path. The model always stays Sonnet.</small></label>
				<div class="row end"><button class="btn primary">${icon('check')} Save settings</button></div>
			</form>
		</div>`;
	$('#recheck').addEventListener('click', () => {
		checkHealth();
		route();
	});
	$('#settingsForm').addEventListener('submit', async (e) => {
		e.preventDefault();
		const f = Object.fromEntries(new FormData(e.target));
		try {
			await api('/api/settings', {
				method: 'PUT',
				body: {
					voice: {en: {name: f.en_name, speed: f.en_speed}, hi: {name: f.hi_name, speed: f.hi_speed}},
					render: {concurrency: f.concurrency, crf: f.crf},
					whisper: {bin: f.whisper_bin, model: f.whisper_model},
					claude: {bin: f.claude_bin},
				},
			});
			toast('Settings saved');
			checkHealth();
		} catch (err) {
			toast(err.message, 'err');
		}
	});
	onJobEvent = null;
	onStoriesEvent = null;
};

// ------------------------------------------------------------------ router
const route = async () => {
	const [name = 'library', ...params] = location.hash.replace(/^#\/?/, '').split('/');
	const v = views[name] ? name : 'library';
	document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === v || (v === 'story' && a.dataset.nav === 'library') || (v === 'job' && a.dataset.nav === 'activity')));
	onLogEvent = null;
	try {
		await views[v](params.map(decodeURIComponent));
	} catch (e) {
		view.innerHTML = `<div class="empty-state"><h2>Something went wrong</h2><p>${esc(e.message)}</p><a class="btn" href="#/library">Back to library</a></div>`;
	}
	paintIcons(view);
};

window.addEventListener('hashchange', () => {
	route();
	view.focus({preventScroll: true});
	window.scrollTo(0, 0);
});
paintIcons();
if (document.readyState === "complete") connectEvents();
else window.addEventListener("load", connectEvents, {once: true});
refreshJobs().catch(() => {});
checkHealth();
setInterval(checkHealth, 60000);
route();
