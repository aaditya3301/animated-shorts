// Deterministic checks on a story script (and its timing, once voiced).
//   npm run lint -- <slug>          exit code 1 if there are errors
// Also imported by the app: lintStory(slug) -> {errors, warnings, stats}
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ROOT} from './config.mjs';

const RULES = JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts', 'lint-rules.json'), 'utf8'));
const L = RULES.limits;

const words = (s) => String(s).trim().split(/\s+/).filter(Boolean);
const sentences = (s) =>
	String(s)
		.split(/(?<=[.!?।…])\s+/)
		.map((x) => x.trim())
		.filter(Boolean);
const norm = (s) => String(s).toLowerCase().replace(/[’]/g, "'");
const has = (text, phrase) => norm(text).includes(norm(phrase));

/** Every literal cue('word') / cueEnd('word') in Story.tsx must exist in the narration. */
export const checkCues = (slug) => {
	const dir = path.join(ROOT, 'src', 'stories', slug);
	const code = fs.existsSync(path.join(dir, 'Story.tsx')) ? fs.readFileSync(path.join(dir, 'Story.tsx'), 'utf8') : '';
	if (!code) return [];
	let story;
	try {
		story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
	} catch {
		return [];
	}
	const n = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');
	const spoken = (story.scenes || []).flatMap((s) => String(s.say || '').split(/\s+/)).map(n);
	const missing = new Set();
	for (const m of code.matchAll(/cue(?:End)?\(\s*(['"`])([^'"`]+)\1/g)) {
		const w = n(m[2]);
		if (w && !spoken.some((x) => x === w || x.startsWith(w))) missing.add(m[2]);
	}
	return [...missing];
};

export const lintStory = (slug) => {
	const dir = path.join(ROOT, 'src', 'stories', slug);
	const errors = [];
	const warnings = [];
	const stats = {};
	const err = (code, msg) => errors.push({code, msg});
	const warn = (code, msg) => warnings.push({code, msg});

	let story;
	try {
		story = JSON.parse(fs.readFileSync(path.join(dir, 'story.json'), 'utf8'));
	} catch (e) {
		err('json', `story.json missing or invalid: ${e.message}`);
		return {errors, warnings, stats};
	}
	const lang = String(story.lang || 'en').startsWith('hi') ? 'hi' : 'en';
	const scenes = Array.isArray(story.scenes) ? story.scenes : [];
	if (!story.title) err('title', 'Missing "title".');
	if (scenes.length < 3) err('scenes', `Only ${scenes.length} scenes; a Short needs at least 3.`);
	const ids = new Set();
	scenes.forEach((s, i) => {
		if (!s.id || !/^[A-Za-z][A-Za-z0-9-]*$/.test(s.id)) err('scene-id', `Scene ${i + 1} has an invalid id "${s.id}".`);
		if (ids.has(s.id)) err('scene-id', `Duplicate scene id "${s.id}".`);
		ids.add(s.id);
		if (!String(s.say || '').trim()) err('say', `Scene "${s.id}" has no narration.`);
		if (!String(s.visual || '').trim()) warn('visual', `Scene "${s.id}" has no visual note.`);
	});
	if (errors.length) return {errors, warnings, stats};

	const all = scenes.map((s) => s.say).join(' ');
	const totalWords = words(all).length;
	stats.words = totalWords;
	stats.scenes = scenes.length;
	stats.estSeconds = Math.round(totalWords / 3.2);

	// --- hook
	const first = sentences(scenes[0].say)[0] || '';
	const hookWords = words(first).length;
	stats.hookWords = hookWords;
	if (hookWords > L.hookMaxWords[lang]) err('hook-long', `Hook is ${hookWords} words ("${first}"). Keep it ≤ ${L.hookMaxWords[lang]} so it lands within 2 s.`);
	for (const p of RULES.badOpeners) if (norm(first).startsWith(norm(p))) err('hook-opener', `Hook opens with "${p}". Start with the payoff or the stake.`);
	if (/^\s*(in\s+)?\d{4}\b/.test(first)) warn('hook-year', 'Hook starts with a year. Put the absurd fact first and the year after.');
	if (!/\d|[A-Z][a-z]+|₹|\$|%/.test(first)) warn('hook-concrete', 'Hook has no number, name or concrete stake.');

	// --- on-screen hook text (three-layer hook)
	if (!story.hookText) {
		warn('hooktext', 'No "hookText" (3–7 word on-screen headline for the first 3 s).');
	} else {
		const n = words(story.hookText).length;
		if (n < L.hookTextWords[0] || n > L.hookTextWords[1]) warn('hooktext-len', `hookText is ${n} words; aim for ${L.hookTextWords.join('–')}.`);
		const a = new Set(words(norm(story.hookText)));
		const b = words(norm(first));
		const overlap = b.length ? b.filter((w) => a.has(w)).length / Math.max(a.size, 1) : 0;
		if (overlap > 0.8 && a.size > 2) warn('hooktext-repeat', 'hookText repeats the spoken hook; it should compress it, not echo it.');
	}
	if (Array.isArray(story.hooks) && story.hooks.length < 5) warn('hook-batch', `Only ${story.hooks.length} hooks in the batch; write 10 across ≥ 3 formulas.`);

	// --- humanizer
	for (const p of RULES.aiIsms) if (has(all, p) || has(story.hookText || '', p)) err('ai-ism', `Sounds like AI: "${p}". Rewrite in plain spoken words.`);
	for (const s of sentences(all)) if (words(s).length > L.sentenceMaxWords) warn('long-sentence', `Long sentence (${words(s).length} words): "${s.slice(0, 80)}…"`);

	// --- CTA + bait
	for (const p of RULES.baitPhrases) if (has(all, p)) err('bait', `Engagement bait: "${p}". Ask for a send/save/stance instead.`);
	const ctaScenes = scenes.filter((s) => RULES.ctaWords.some((w) => has(s.say, w)));
	stats.ctaScenes = ctaScenes.map((s) => s.id);
	if (ctaScenes.length > 1) warn('cta-many', `CTA appears in ${ctaScenes.length} scenes (${stats.ctaScenes.join(', ')}). Use one ask, at the end.`);
	if (ctaScenes.length && ctaScenes[0] !== scenes[scenes.length - 1] && scenes.indexOf(ctaScenes[0]) < scenes.length / 2) warn('cta-early', 'CTA comes before the payoff.');
	if (has(all, 'subscribe')) warn('subscribe', '"Subscribe" asks hurt Shorts loops; prefer send/save/comment-a-stance.');

	// --- re-hook in scenes 2..4
	const early = scenes.slice(1, 4).map((s) => s.say).join(' ');
	if (!RULES.rehookMarkers.some((m) => has(` ${early} `, m))) warn('rehook', 'No re-hook/turn in scenes 2–4 (e.g. "But then…"). Add one around 5–8 s.');

	// --- length band
	const target = String(story.targetSeconds || (totalWords < 100 ? 30 : totalWords < 160 ? 45 : 60));
	const band = L.durationBand[target] || L.durationBand['45'];
	if (stats.estSeconds < band[0] - 4) warn('short', `About ${stats.estSeconds}s of narration; target is ${band[0]}–${band[1]}s.`);
	if (stats.estSeconds > band[1] + 6) warn('long', `About ${stats.estSeconds}s of narration; target is ${band[0]}–${band[1]}s.`);

	// --- animation still matches the narration
	for (const w of checkCues(slug)) err('cue-missing', `Story.tsx syncs to the word "${w}", which is no longer in the narration. Update the cue() call.`);

	// --- timing checks once voiced
	const tlFile = path.join(dir, 'timeline.json');
	if (fs.existsSync(tlFile)) {
		const tl = JSON.parse(fs.readFileSync(tlFile, 'utf8'));
		stats.duration = tl.duration;
		const w0 = tl.scenes?.[0]?.words || [];
		const hookEnd = w0[Math.min(hookWords, w0.length) - 1]?.e;
		if (hookEnd) {
			stats.hookLandsAt = +hookEnd.toFixed(2);
			if (hookEnd > L.hookLandsBySeconds) warn('hook-slow', `Spoken hook lands at ${hookEnd.toFixed(1)}s; aim for ≤ ${L.hookLandsBySeconds}s (shorter hook or faster voice).`);
		}
		const spoken = tl.scenes.reduce((a, s) => a + (s.words.at(-1)?.e - s.words[0]?.s || 0), 0);
		const wps = totalWords / Math.max(1, spoken);
		stats.wordsPerSecond = +wps.toFixed(2);
		if (wps < L.wordsPerSecond[0]) warn('slow', `Narration is slow (${wps.toFixed(1)} words/s). Try voice speed +0.1.`);
		if (wps > L.wordsPerSecond[1]) warn('fast', `Narration is fast (${wps.toFixed(1)} words/s).`);
		if (tl.duration < band[0] - 4 || tl.duration > band[1] + 8) warn('duration', `Video is ${tl.duration.toFixed(0)}s; target ${band[0]}–${band[1]}s.`);
	}
	return {errors, warnings, stats};
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const slug = process.argv[2];
	if (!slug) {
		console.error('usage: npm run lint -- <slug>');
		process.exit(2);
	}
	const r = lintStory(slug);
	for (const e of r.errors) console.log(`✗ [${e.code}] ${e.msg}`);
	for (const w of r.warnings) console.log(`! [${w.code}] ${w.msg}`);
	console.log(`stats: ${JSON.stringify(r.stats)}`);
	console.log(r.errors.length ? `${r.errors.length} error(s)` : 'OK');
	process.exit(r.errors.length ? 1 : 0);
}
