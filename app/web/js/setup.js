import {$, $$, action, api, confirmDialog, del, esc, fmtTokens, fmtWhen, icon, post, put, state, toast, totalIn, view, voiceEngine} from './core.js';

const CAST = ['ravi', 'meera', 'arjun', 'priya', 'dadi', 'dadu', 'boss', 'kid', 'sam', 'neha', 'inventor', 'singh'];
const FORMATS = ['story', 'origin', 'life-hack', 'explainer', 'myth-vs-fact', 'list', 'experiment', 'build'];
const lines = (a) => (a || []).join('\n');
const split = (s) =>
	String(s || '')
		.split(/\n|,/)
		.map((x) => x.trim())
		.filter(Boolean);

// ------------------------------------------------------------------ channels
export const channelsView = async (_, query) => {
	const [channels, voices] = await Promise.all([api('/api/channels'), state.voices || api('/api/voices')]);
	state.voices = voices;
	const c = channels.find((x) => x.id === query.get('id')) || channels[0];
	const v = view();
	const opt = (arr, cur) => arr.map((x) => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
	v.innerHTML = `
		<div class="page-head">
			<div><h1>Channels</h1><p>Each channel has its own niche, voice, look and schedule — this is what keeps your videos from looking mass-produced.</p></div>
			<div class="row"><select class="input" id="pick" style="max-width:220px">${channels.map((x) => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button class="btn" id="add">${icon('plus')} New channel</button></div>
		</div>
		<form id="ch" class="settings">
			<div class="card pad stack">
				<div class="section-title"><h2>Identity</h2></div>
				<label class="field"><span>Name</span><input class="input" name="name" value="${esc(c.name)}"></label>
				<label class="field"><span>Niche</span><textarea class="input" name="niche" rows="2">${esc(c.niche)}</textarea></label>
				<label class="field"><span>Audience</span><textarea class="input" name="audience" rows="2">${esc(c.audience)}</textarea></label>
				<label class="field"><span>Tone</span><input class="input" name="tone" value="${esc(c.tone)}"></label>
				<label class="field"><span>Content pillars <small>(one per line)</small></span><textarea class="input" name="pillars" rows="4">${esc(lines(c.pillars))}</textarea></label>
				<label class="field"><span>Never say <small>(banned phrases, one per line)</small></span><textarea class="input" name="bannedPhrases" rows="3">${esc(lines(c.bannedPhrases))}</textarea></label>
				<div class="field"><span>Preferred formats</span><div class="seg">${FORMATS.map((f) => `<label><input type="checkbox" name="formats" value="${f}" ${c.formats.includes(f) ? 'checked' : ''}><span>${f}</span></label>`).join('')}</div></div>
			</div>
			<div class="stack">
				<div class="card pad stack">
					<div class="section-title"><h2>Look & voice</h2></div>
					<div class="form-grid">
						<label class="field"><span>Language</span><select class="input" name="language"><option value="en" ${c.language === 'en' ? 'selected' : ''}>English</option><option value="hi" ${c.language === 'hi' ? 'selected' : ''}>Hindi / Hinglish</option></select></label>
						<label class="field"><span>Voice</span><select class="input" name="voiceName"><option value="" ${c.voice?.name ? '' : 'selected'}>Default voice from Settings</option>${[...voices.en, ...voices.hi].map((o) => `<option value="${o.id}" ${o.id === c.voice?.name ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>
						<label class="field"><span>Theme</span><select class="input" name="theme">${opt(['paper', 'mint', 'night'], c.theme)}</select></label>
						<label class="field"><span>Captions</span><select class="input" name="captionStyle">${opt(['karaoke', 'story', 'highlight', 'keyword'], c.captionStyle)}</select></label>
					</div>
					<div class="field"><span>Recurring cast</span><div class="seg">${CAST.map((n) => `<label><input type="checkbox" name="cast" value="${n}" ${c.cast.includes(n) ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div>
				</div>
				<div class="card pad stack">
					<div class="section-title"><h2>Posting</h2></div>
					<div class="form-grid">
						<label class="field"><span>Daily slots <small>(HH:MM, comma-separated)</small></span><input class="input" name="slots" value="${esc(c.posting.slots.join(', '))}"></label>
						<label class="field"><span>Time zone</span><input class="input" name="timezone" value="${esc(c.posting.timezone)}"></label>
					</div>
					<label class="check-row"><input type="checkbox" name="requireApproval" ${c.posting.requireApproval ? 'checked' : ''}> Require my approval before anything is posted</label>
					<label class="check-row"><input type="checkbox" name="yt_madeForKids" ${c.posting.youtube.madeForKids ? 'checked' : ''}> YouTube: made for kids</label>
					<label class="check-row"><input type="checkbox" name="yt_synthetic" ${c.posting.youtube.syntheticMedia ? 'checked' : ''}> YouTube: disclose altered/synthetic content <small class="muted">(not needed for fully animated cartoons)</small></label>
					<label class="check-row"><input type="checkbox" name="ig_aiLabel" ${c.posting.instagram.aiLabel ? 'checked' : ''}> Instagram: add the "AI info" label</label>
					<label class="field"><span>Instagram default</span><select class="input" name="ig_trial"><option value="">Post to everyone</option><option value="MANUAL" ${c.posting.instagram.trial === 'MANUAL' ? 'selected' : ''}>Trial reel (I share manually)</option><option value="SS_PERFORMANCE" ${c.posting.instagram.trial === 'SS_PERFORMANCE' ? 'selected' : ''}>Trial reel (auto-share winners)</option></select></label>
				</div>
				<div class="card pad stack">
					<div class="section-title"><h2>Automations</h2></div>
					<label class="check-row"><input type="checkbox" name="ap_enabled" ${c.autopilot.enabled ? 'checked' : ''}> <b>Autopilot:</b> every night make videos from the top ideas and leave them for my approval</label>
					<div class="form-grid"><label class="field"><span>Start at</span><input class="input" type="time" name="ap_at" value="${esc(c.autopilot.at)}"></label><label class="field"><span>Videos per night</span><input class="input" type="number" min="1" max="3" name="ap_count" value="${c.autopilot.count}"></label></div>
					<label class="check-row"><input type="checkbox" name="dm_enabled" ${c.commentDm.enabled ? 'checked' : ''}> <b>Comment keyword → DM</b> on Instagram (experimental)</label>
					<label class="field"><span>Rules <small>(KEYWORD = message, one per line; videos can add their own)</small></span><textarea class="input" name="dm_rules" rows="3" placeholder="GUIDE = Here's the free guide: https://…">${esc((c.commentDm.rules || []).map((r) => `${r.keyword} = ${r.message}`).join('\n'))}</textarea></label>
				</div>
				<div class="row end">${channels.length > 1 ? `<button type="button" class="btn danger" id="delCh">${icon('trash')} Delete channel</button>` : ''}<button class="btn primary">${icon('check')} Save channel</button></div>
			</div>
		</form>`;
	$('#pick').addEventListener('change', (e) => (location.hash = `#/channels?id=${e.target.value}`));
	$('#add').addEventListener(
		'click',
		action(async () => {
			const name = prompt('Channel name?');
			if (!name) return;
			const n = await post('/api/channels', {name});
			location.hash = `#/channels?id=${n.id}`;
		}),
	);
	$('#delCh')?.addEventListener(
		'click',
		action(async () => {
			if (!(await confirmDialog(`Delete channel “${c.name}”?`, 'Its videos stay in the library.'))) return;
			await del(`/api/channels/${c.id}`);
			location.hash = '#/channels';
		}),
	);
	$('#ch').addEventListener(
		'submit',
		action(async (e) => {
			e.preventDefault();
			const f = e.target;
			const fd = new FormData(f);
			const voiceName = fd.get('voiceName') || '';
			const engine = voiceName ? voiceEngine(voiceName) : '';
			await put(`/api/channels/${c.id}`, {
				name: fd.get('name'),
				niche: fd.get('niche'),
				audience: fd.get('audience'),
				tone: fd.get('tone'),
				pillars: split(fd.get('pillars')),
				bannedPhrases: split(fd.get('bannedPhrases')),
				formats: fd.getAll('formats'),
				language: fd.get('language'),
				voice: {engine, name: voiceName, speed: c.voice?.speed || 1.05},
				theme: fd.get('theme'),
				captionStyle: fd.get('captionStyle'),
				cast: fd.getAll('cast'),
				posting: {
					...c.posting,
					slots: split(fd.get('slots')).filter((s) => /^\d{1,2}:\d{2}$/.test(s)),
					timezone: fd.get('timezone') || 'Asia/Kolkata',
					requireApproval: f.requireApproval.checked,
					youtube: {...c.posting.youtube, madeForKids: f.yt_madeForKids.checked, syntheticMedia: f.yt_synthetic.checked},
					instagram: {...c.posting.instagram, aiLabel: f.ig_aiLabel.checked, trial: fd.get('ig_trial') || null},
				},
				autopilot: {enabled: f.ap_enabled.checked, at: fd.get('ap_at') || '02:00', count: Math.max(1, Math.min(3, Number(fd.get('ap_count')) || 1))},
				commentDm: {
					enabled: f.dm_enabled.checked,
					rules: String(fd.get('dm_rules') || '')
						.split('\n')
						.map((l) => l.split('='))
						.filter((p) => p.length >= 2 && p[0].trim())
						.map(([k, ...m]) => ({keyword: k.trim(), message: m.join('=').trim()})),
				},
			});
			toast('Channel saved');
		}),
	);
};

// ------------------------------------------------------------------ accounts
export const accountsView = async () => {
	const acc = await api('/api/accounts');
	const y = acc.youtube;
	const g = acc.instagram;
	const e = acc.elevenlabs || {connected: false};
	const v = view();
	v.innerHTML = `
		<div class="page-head"><div><h1>Accounts</h1><p>Connect one YouTube channel and one Instagram professional account. Tokens are encrypted with Windows DPAPI and stored outside the repo.</p></div></div>
		${acc.dryRun ? '<div class="alert info" style="margin-bottom:14px">Dry-run mode is on — connecting works, but posts are simulated. Turn it off in Settings → Publishing.</div>' : ''}
		<div class="two">
			<div class="card pad stack">
				<div class="section-title"><h2>${icon('youtube')} YouTube</h2>${y.connected ? '<span class="pill done">connected</span>' : '<span class="pill draft">not connected</span>'}</div>
				${
					y.connected
						? `<p>Channel: <b>${esc(y.channel?.title || '')}</b></p>${y.missingScopes?.length ? `<div class="alert warn">Missing permissions: ${esc(y.missingScopes.join(', '))} — reconnect and tick every box.</div>` : ''}<div class="row"><button class="btn" id="ytConnect">${icon('refresh')} Reconnect</button><button class="btn danger" id="ytOff">Disconnect</button></div>`
						: `<ol class="guide">
							<li>Open <a href="https://console.cloud.google.com/" target="_blank">Google Cloud Console</a> → create a project.</li>
							<li>APIs & Services → Library → enable <b>YouTube Data API v3</b> and <b>YouTube Analytics API</b>.</li>
							<li>OAuth consent screen → User type <b>External</b> (or Personal if offered) → add yourself as a test user → then <b>Publish app → In production</b> (otherwise you must reconnect every 7 days).</li>
							<li>Credentials → Create credentials → <b>OAuth client ID</b> → Application type <b>Desktop app</b> → Download JSON.</li>
							<li>Paste the JSON below, then Connect and approve in the browser.</li>
						</ol>
						<label class="field"><span>OAuth client JSON ${y.configured ? '<span class="pill done">saved</span>' : ''}</span><textarea class="input mono" id="ytJson" rows="4" placeholder='{"installed":{"client_id":"…","client_secret":"…"}}'></textarea></label>
						<div class="row end"><button class="btn" id="ytSave">${icon('check')} Save client</button><button class="btn primary" id="ytConnect" ${y.configured ? '' : 'disabled'}>${icon('youtube')} Connect YouTube</button></div>`
				}
			</div>
			<div class="card pad stack">
				<div class="section-title"><h2>${icon('instagram')} Instagram</h2>${g.connected ? '<span class="pill done">connected</span>' : '<span class="pill draft">not connected</span>'}</div>
				${
					g.connected
						? `<p>Account: <b>@${esc(g.username || '')}</b> (${esc(g.account_type || '')}) · token ${g.daysLeft != null ? `expires in <b>${g.daysLeft} days</b> (auto-refreshed)` : 'does not expire'}</p><div class="row"><button class="btn" id="igRefresh">${icon('refresh')} Refresh token</button><button class="btn danger" id="igOff">Disconnect</button></div>`
						: `<ol class="guide">
							<li>Make your Instagram a <b>Professional</b> account (Creator or Business): Settings → Account type.</li>
							<li>Go to <a href="https://developers.facebook.com/apps" target="_blank">Meta for Developers</a> → Create app → type <b>Business</b> → add the <b>Instagram</b> product.</li>
							<li>Instagram → <b>API setup with Instagram business login</b> → Add account → log in with your Instagram → <b>Generate token</b>.</li>
							<li>Paste the token below. (No app review is needed for your own account.)</li>
						</ol>
						<label class="field"><span>Access token</span><input class="input mono" id="igToken" placeholder="IGAA…"></label>
						<details><summary class="small">Using a Facebook-login / system-user token instead?</summary><div class="form-grid" style="margin-top:8px"><label class="field"><span>Host</span><select class="input" id="igHost"><option value="graph.instagram.com">graph.instagram.com</option><option value="graph.facebook.com">graph.facebook.com</option></select></label><label class="field"><span>IG user id</span><input class="input" id="igUser" placeholder="1784…"></label></div></details>
						<div class="row end"><button class="btn primary" id="igSave">${icon('instagram')} Connect Instagram</button></div>`
				}
				<p class="small muted">Posting a Reel needs a public video URL for a minute: the app opens a temporary Cloudflare tunnel that only serves that one file, then closes it.</p>
			</div>
		</div>
		<div class="card pad stack">
			<div class="section-title"><h2>${icon('mic')} ElevenLabs voices <span class="small muted">optional</span></h2>${e.connected ? '<span class="pill done">connected</span>' : '<span class="pill draft">not connected</span>'}</div>
			${
				e.connected
					? `${
							e.limit
								? `<p>Plan <b>${esc(e.tier)}</b> · <b>${e.used.toLocaleString()}</b> of ${e.limit.toLocaleString()} credits used this month · resets ${esc(fmtWhen(e.resetAt))}</p>
						<div class="meter"><span style="width:${Math.min(100, (e.used / e.limit) * 100).toFixed(1)}%"></span></div>
						<p class="small muted">About <b>${e.videosLeft}</b> more 45-second voice-overs this month (~850 credits each on Multilingual v2 or v4, half that on Flash/Turbo). Cached scenes are never billed twice.</p>`
								: `<p class="small muted">Connected. ${esc(e.error || '')} (Give the key the “User: read” permission to see your credit balance here.)</p>`
						}
						<p class="small">Your ElevenLabs voices now appear first (★) in every voice picker. Choose the default and the model in <a href="#/settings">Settings</a>.</p>
						<div class="row"><button class="btn danger" id="elOff">Disconnect</button></div>`
					: `<p class="muted">Studio-quality English (and Hindi) narration. Without it the app uses the free offline Kokoro voices.</p>
						<ol class="guide">
							<li>Sign in at <a href="https://elevenlabs.io/app/settings/api-keys" target="_blank">elevenlabs.io → Developers → API keys</a>.</li>
							<li>Create a key with <b>Text to Speech</b> access, <b>Voices: read</b> and <b>User: read</b> (for the credit meter).</li>
							<li>Paste it below. A paid plan (Starter or above) is needed to monetise videos with these voices.</li>
						</ol>
						<label class="field"><span>API key</span><input class="input mono" id="elKey" placeholder="sk_…" autocomplete="off"></label>
						<div class="row end"><button class="btn primary" id="elSave">${icon('check')} Connect ElevenLabs</button></div>`
			}
		</div>`;
	$('#ytSave')?.addEventListener(
		'click',
		action(async () => {
			const raw = $('#ytJson').value.trim();
			const r = await post('/api/accounts/youtube/client', {json: JSON.parse(raw)});
			toast(r.warning || 'Client saved');
			accountsView();
		}),
	);
	$('#ytConnect')?.addEventListener(
		'click',
		action(async () => {
			const {url} = await api('/api/accounts/youtube/connect');
			window.open(url, '_blank');
			toast('Approve access in the new tab, then come back here.');
		}),
	);
	$('#ytOff')?.addEventListener('click', action(async () => (await post('/api/accounts/youtube/disconnect'), accountsView())));
	$('#igSave')?.addEventListener(
		'click',
		action(async () => {
			const r = await post('/api/accounts/instagram', {accessToken: $('#igToken').value, host: $('#igHost')?.value, igUserId: $('#igUser')?.value || undefined});
			toast(`Connected @${r.username}`);
			accountsView();
		}),
	);
	$('#igRefresh')?.addEventListener('click', action(async () => (await post('/api/accounts/instagram/refresh'), toast('Token refreshed'), accountsView())));
	$('#igOff')?.addEventListener('click', action(async () => (await post('/api/accounts/instagram/disconnect'), accountsView())));
	$('#elSave')?.addEventListener(
		'click',
		action(async () => {
			await post('/api/accounts/elevenlabs', {apiKey: $('#elKey').value});
			state.voices = null;
			toast('ElevenLabs connected');
			accountsView();
		}),
	);
	$('#elOff')?.addEventListener('click', action(async () => (await post('/api/accounts/elevenlabs/disconnect'), (state.voices = null), accountsView())));
	window.addEventListener('focus', function once() {
		window.removeEventListener('focus', once);
		if (location.hash.startsWith('#/accounts')) accountsView();
	});
};

// ------------------------------------------------------------------ settings
export const settingsView = async () => {
	const [{checks}, {config}, voices, usage] = await Promise.all([api('/api/system'), api('/api/settings'), state.voices || api('/api/voices'), api('/api/usage')]);
	state.voices = voices;
	const opt = (lang, cur) => voices[lang].map((o) => `<option value="${o.id}" ${o.id === cur ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
	const lex = Object.entries(config.voice?.lexicon || {})
		.map(([k, val]) => `${k} = ${val}`)
		.join('\n');
	const v = view();
	v.innerHTML = `
		<div class="page-head"><div><h1>Settings</h1><p>Saved to <span class="mono">shorts.config.local.json</span> (not committed).</p></div></div>
		<div class="settings">
			<div class="stack">
				<div class="card pad">
					<div class="section-title"><h2>System</h2><button class="btn" id="recheck">${icon('refresh')} Re-check</button></div>
					<div class="checks">${checks.map((c) => `<div class="check"><span class="${c.ok ? 'ok' : c.required ? 'no' : 'opt'}">${icon(c.ok ? 'check' : 'x')}</span><div><div>${esc(c.label)}</div>${c.ok ? `<div class="small muted">${esc(c.detail)}</div>` : `<div class="small muted">Fix: <code>${esc(c.fix)}</code></div>`}</div><span class="small muted">${c.required ? '' : 'optional'}</span></div>`).join('')}</div>
				</div>
				<div class="card pad">
					<div class="section-title"><h2>Claude</h2></div>
					<p class="muted" style="margin-bottom:12px">All writing runs headless through your Claude Code login on <b>Claude Sonnet</b> only, with tool access limited to this repo plus typecheck and preview commands.</p>
					<div class="kv"><div><b>Sonnet</b><span>model (fixed)</span></div><div><b>${fmtTokens(usage.output)}</b><span>tokens written</span></div><div><b>${fmtTokens(totalIn(usage))}</b><span>tokens read</span></div><div><b>${usage.videosCreated}</b><span>videos generated</span></div></div>
				</div>
			</div>
			<form class="card pad stack" id="settingsForm">
				<div class="section-title"><h2>Publishing</h2></div>
				<label class="check-row"><input type="checkbox" name="dryRun" ${config.publishing?.dryRun ? 'checked' : ''}> Dry run — simulate posting (restart needed)</label>
				<div class="section-title"><h2>Voice defaults</h2></div>
				<div class="form-grid">
					<label class="field"><span>English voice</span><select class="input" name="en_name">${opt('en', config.voice.en.name)}</select></label>
					<label class="field"><span>Speed</span><input class="input" type="number" name="en_speed" min="0.7" max="1.4" step="0.05" value="${config.voice.en.speed}"></label>
					<label class="field"><span>Hindi voice</span><select class="input" name="hi_name">${opt('hi', config.voice.hi.name)}</select></label>
					<label class="field"><span>Speed</span><input class="input" type="number" name="hi_speed" min="0.7" max="1.4" step="0.05" value="${config.voice.hi.speed}"></label>
				</div>
				${
					voices.elevenlabs?.connected
						? `<div class="form-grid">
					<label class="field" style="grid-column:1/-1"><span>ElevenLabs model</span><select class="input" name="el_model">${voices.elevenlabs.models.map((m) => `<option value="${m.id}" ${m.id === (config.voice.elevenlabs?.model || voices.elevenlabs.defaultModel) ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}</select></label>
					<label class="field"><span>Stability <small>(lower = more expressive)</small></span><input class="input" type="number" name="el_stability" min="0" max="1" step="0.05" value="${config.voice.elevenlabs?.stability ?? 0.45}"></label>
					<label class="field"><span>Style <small>(Multilingual v2 only, 0 = most stable)</small></span><input class="input" type="number" name="el_style" min="0" max="1" step="0.05" value="${config.voice.elevenlabs?.style ?? 0}"></label>
				</div>`
						: '<p class="small muted">Want studio-quality voices? Connect ElevenLabs in <a href="#/accounts">Accounts</a>.</p>'
				}
				<label class="field"><span>Pronunciation fixes <small>(word = how to say it, one per line)</small></span><textarea class="input mono" name="lexicon" rows="3" placeholder="Claude = Clawd">${esc(lex)}</textarea></label>
				<div class="section-title"><h2>Rendering</h2></div>
				<div class="form-grid">
					<label class="field"><span>Parallel frames</span><input class="input" type="number" name="concurrency" min="0" max="16" value="${config.render.concurrency}"><small>0 = automatic</small></label>
					<label class="field"><span>Quality (CRF)</span><input class="input" type="number" name="crf" min="12" max="30" value="${config.render.crf}"><small>Lower = better quality, bigger file.</small></label>
				</div>
				<div class="section-title"><h2>whisper.cpp</h2></div>
				<label class="field"><span>whisper-cli path</span><input class="input mono" name="whisper_bin" value="${esc(config.whisper.bin)}"></label>
				<label class="field"><span>English model (.bin)</span><input class="input mono" name="whisper_model" value="${esc(config.whisper.model)}"></label>
				<label class="field"><span>Multilingual model <small>(for breaking down non-English references)</small></span><input class="input mono" name="whisper_multilingual" value="${esc(config.whisper.multilingual || '')}"></label>
				<label class="field"><span>Claude Code CLI</span><input class="input mono" name="claude_bin" value="${esc(config.claude.bin)}"><small>Command or full path. The model always stays Sonnet.</small></label>
				<div class="row end"><button class="btn primary">${icon('check')} Save settings</button></div>
			</form>
		</div>`;
	$('#recheck').addEventListener('click', () => settingsView());
	$('#settingsForm').addEventListener(
		'submit',
		action(async (e) => {
			e.preventDefault();
			const f = Object.fromEntries(new FormData(e.target));
			const lexicon = Object.fromEntries(
				String(f.lexicon || '')
					.split('\n')
					.map((l) => l.split('='))
					.filter((p) => p.length === 2 && p[0].trim())
					.map(([k, val]) => [k.trim(), val.trim()]),
			);
			const r = await put('/api/settings', {
				voice: {en: {name: f.en_name, speed: f.en_speed}, hi: {name: f.hi_name, speed: f.hi_speed}},
				...(f.el_model && {elevenlabs: {model: f.el_model, stability: f.el_stability, style: f.el_style}}),
				lexicon,
				render: {concurrency: f.concurrency, crf: f.crf},
				whisper: {bin: f.whisper_bin, model: f.whisper_model, multilingual: f.whisper_multilingual},
				claude: {bin: f.claude_bin},
				publishing: {dryRun: !!e.target.dryRun.checked},
			});
			toast(r.note || 'Settings saved');
		}),
	);
};
