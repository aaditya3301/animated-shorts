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
			<div><div class="eyebrow">Setup</div><h1>Brand settings</h1><p>Each brand has its own niche, voice, look and schedule. That keeps your videos from looking mass-produced. Connect its YouTube and Instagram on the brand page.</p></div>
			<div class="row"><select class="input" id="pick" style="max-width:220px">${channels.map((x) => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><button class="btn" id="add">${icon('plus')} New brand</button></div>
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
				<div class="row end">${channels.length > 1 ? `<button type="button" class="btn danger" id="delCh">${icon('trash')} Delete brand</button>` : ''}<button class="btn primary">${icon('check')} Save brand</button></div>
			</div>
		</form>`;
	$('#pick').addEventListener('change', (e) => (location.hash = `#/channels?id=${e.target.value}`));
	$('#add').addEventListener(
		'click',
		action(async () => {
			const name = prompt('Name of the new brand?');
			if (!name) return;
			const n = await post('/api/channels', {name});
			window.dispatchEvent(new Event('brands-changed'));
			location.hash = `#/brand/${n.id}`;
		}),
	);
	$('#delCh')?.addEventListener(
		'click',
		action(async () => {
			if (!(await confirmDialog(`Delete brand “${c.name}”?`, 'Its profile is removed. Its videos stay in the library; its YouTube and Instagram are not touched.'))) return;
			await del(`/api/channels/${c.id}`);
			window.dispatchEvent(new Event('brands-changed'));
			location.hash = '#/home';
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
			toast('Brand saved');
			window.dispatchEvent(new Event('brands-changed'));
		}),
	);
};

// ------------------------------------------------------------------ connections (shared keys + every brand's logins)
const hueOf = (id) => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 17);
export const accountsView = async () => {
	const acc = await api('/api/accounts');
	const e = acc.elevenlabs || {connected: false};
	const v = view();
	v.innerHTML = `
		<div class="page-head"><div><div class="eyebrow">Setup</div><h1>Connections</h1><p>Each brand has its own YouTube channel and Instagram account. The Google client and ElevenLabs are shared. Logins are encrypted with Windows DPAPI and stay on this PC.</p></div></div>
		${acc.dryRun ? '<div class="alert info" style="margin-bottom:14px">Dry-run mode is on: connecting works, but posts are simulated. Turn it off in Settings → Publishing.</div>' : ''}
		<div class="card pad" style="margin-bottom:18px">
			<div class="section-title"><h2>${icon('tv')} Brand accounts</h2><span class="small muted">connect each brand on its own page</span></div>
			<div class="conn-table">
				${acc.brands
					.map(
						(b) => `<a class="conn-row" href="#/brand/${esc(b.id)}">
							<span class="avatar" style="width:34px;height:34px;font-size:13px;--h:${hueOf(b.id)}">${esc(
								String(b.name)
									.split(/\s+/)
									.slice(0, 2)
									.map((w) => w[0]?.toUpperCase() || '')
									.join(''),
							)}</span>
							<b>${esc(b.name)}</b>
							<span class="plat-chip youtube ${b.youtube?.connected ? 'on' : 'off'}">${icon('youtube')}<span>${b.youtube?.connected ? esc(b.youtube.channel?.title || 'connected') : 'not connected'}</span></span>
							<span class="plat-chip instagram ${b.instagram?.connected ? 'on' : 'off'}">${icon('instagram')}<span>${b.instagram?.connected ? `@${esc(b.instagram.username || '')}` : 'not connected'}</span></span>
							<span class="small muted">Manage →</span>
						</a>`,
					)
					.join('')}
			</div>
		</div>
		<div class="two">
			<div class="card pad stack">
				<div class="section-title"><h2>${icon('youtube')} Google OAuth client <span class="small muted">shared</span></h2>${acc.youtubeClient ? '<span class="pill done">saved</span>' : '<span class="pill draft">not set</span>'}</div>
				<ol class="guide">
					<li>Open <a href="https://console.cloud.google.com/" target="_blank">Google Cloud Console</a> → create a project.</li>
					<li>Enable <b>YouTube Data API v3</b> and <b>YouTube Analytics API</b>.</li>
					<li>OAuth consent screen: User type <b>External</b>, add yourself as a test user, fill in Branding (home page + privacy policy), then <b>Publish app → In production</b>.</li>
					<li>Credentials → <b>OAuth client ID</b> → <b>Desktop app</b> → Download JSON, paste it below.</li>
					<li>Then open each brand and click <b>Connect YouTube</b>. One Google account can own several channels; pick the right one each time.</li>
				</ol>
				<label class="field"><span>OAuth client JSON</span><textarea class="input mono" id="ytJson" rows="3" placeholder='{"installed":{"client_id":"…","client_secret":"…"}}'></textarea></label>
				<div class="row end"><button class="btn primary" id="ytSave">${icon('check')} Save client</button></div>
			</div>
			<div class="card pad stack">
				<div class="section-title"><h2>${icon('instagram')} Getting an Instagram token</h2><span class="small muted">once per brand</span></div>
				<ol class="guide">
					<li>Make the Instagram account <b>Professional</b> (Creator or Business).</li>
					<li><a href="https://developers.facebook.com/apps" target="_blank">Meta for Developers</a> → your app → <b>Instagram → API setup with Instagram business login</b>.</li>
					<li><b>Add account</b> → log in with that brand's Instagram → <b>Generate token</b>. Check the permissions include content publish, insights, comments and messages.</li>
					<li>Open the brand in this app and paste the token under Instagram. It renews itself before the 60 days run out.</li>
				</ol>
				<p class="small muted">Posting a Reel needs a public video URL for a minute: the app opens a temporary Cloudflare tunnel that only serves that one file, then closes it.</p>
			</div>
		</div>
		<div class="card pad stack">
			<div class="section-title"><h2>${icon('mic')} ElevenLabs voices <span class="small muted">shared, optional</span></h2>${e.connected ? '<span class="pill done">connected</span>' : '<span class="pill draft">not connected</span>'}</div>
			${
				e.connected
					? `${
							e.limit
								? `<p>Plan <b>${esc(e.tier)}</b> · <b>${e.used.toLocaleString()}</b> of ${e.limit.toLocaleString()} credits used this month · resets ${esc(fmtWhen(e.resetAt))}</p>
						<div class="meter"><span style="width:${Math.min(100, (e.used / e.limit) * 100).toFixed(1)}%"></span></div>
						<p class="small muted">About <b>${e.videosLeft}</b> more 45-second voice-overs this month (~850 credits each on Multilingual v2 or v4, half that on Flash/Turbo). Cached scenes are never billed twice.</p>`
								: `<p class="small muted">Connected. ${esc(e.error || '')}</p>`
						}
						<div class="row"><button class="btn danger" id="elOff">Disconnect</button></div>`
					: `<p class="muted">Studio-quality narration. Without it the app uses the free offline Kokoro voices.</p>
						<label class="field"><span>API key</span><input class="input mono" id="elKey" placeholder="sk_…" autocomplete="off"></label>
						<div class="row end"><button class="btn primary" id="elSave">${icon('check')} Connect ElevenLabs</button></div>`
			}
		</div>`;
	$('#ytSave').addEventListener(
		'click',
		action(async () => {
			const r = await post('/api/accounts/youtube/client', {json: JSON.parse($('#ytJson').value.trim())});
			toast(r.warning || 'Client saved. Now connect YouTube on each brand page.');
			accountsView();
		}),
	);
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
