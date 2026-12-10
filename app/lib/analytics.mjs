// Pull metrics for published posts, keep snapshots, compare with the channel baseline and diagnose.
import {dataFile, readJson, writeJson} from './store.mjs';
import {withAccount} from './account.mjs';
import {posts} from './publish.mjs';
import * as yt from './platforms/youtube.mjs';
import * as ig from './platforms/instagram.mjs';

const fileFor = (postId) => dataFile('analytics', `${postId}.json`);
export const getAnalytics = (postId) => readJson(fileFor(postId), {snapshots: [], retention: []});

const latest = (postId) => {
	const a = getAnalytics(postId);
	return a.snapshots.at(-1)?.metrics || null;
};

/** Normalised metrics so both platforms can be compared on the same dashboard. */
const normYouTube = (stats, an, duration) => ({
	views: an?.views || stats?.views || 0,
	engagedViews: an?.engagedViews ?? null,
	likes: an?.likes ?? stats?.likes ?? 0,
	comments: an?.comments ?? stats?.comments ?? 0,
	shares: an?.shares ?? 0,
	subscribersGained: an?.subscribersGained ?? 0,
	avgViewPct: an?.averageViewPercentage ?? null,
	avgViewSec: an?.averageViewDuration ?? null,
	duration,
	hold3s: null,
});

const normInstagram = (m, duration) => ({
	views: m?.views || 0,
	reach: m?.reach ?? null,
	likes: m?.likes ?? 0,
	comments: m?.comments ?? 0,
	shares: m?.shares ?? 0,
	saves: m?.saved ?? 0,
	skipRate: m?.skipRate ?? null,
	avgViewSec: m?.avgWatchTimeMs != null ? m.avgWatchTimeMs / 1000 : null,
	avgViewPct: m?.avgWatchTimeMs != null && duration ? Math.min(200, (m.avgWatchTimeMs / 10 / duration) * 1) : null,
	duration,
});

export const syncPost = (p) => withAccount(p.channel, () => syncPostForBrand(p));

const syncPostForBrand = async (p) => {
	if (!p.remoteId || p.status !== 'published') return null;
	const meta = readJson(dataFile('..', 'src', 'stories', p.slug, 'timeline.json'), {});
	const duration = meta.duration || null;
	const a = getAnalytics(p.id);
	let metrics;
	if (p.platform === 'youtube') {
		const stats = (await yt.fetchStats([p.remoteId]))[p.remoteId];
		let an = null;
		try {
			an = await yt.fetchAnalytics(p.remoteId);
			if (an?.retention?.length) a.retention = an.retention;
		} catch (e) {
			a.lastError = e.message;
		}
		metrics = normYouTube(stats, an, duration);
		if (a.retention?.length) {
			const at3 = a.retention.find((r) => r.t * (duration || 40) >= 3) || a.retention[2];
			metrics.hold3s = at3 ? Math.round(at3.watchRatio * 100) : null;
		}
	} else {
		metrics = normInstagram(await ig.fetchInsights(p.remoteId), duration);
	}
	a.snapshots.push({at: Date.now(), metrics});
	if (a.snapshots.length > 200) a.snapshots.splice(0, a.snapshots.length - 200);
	writeJson(fileFor(p.id), a);
	return metrics;
};

export const syncAll = async ({log = () => {}} = {}) => {
	const now = Date.now();
	const list = posts.all().filter((p) => p.status === 'published' && p.remoteId);
	let n = 0;
	for (const p of list) {
		const age = now - (p.publishedAt || now);
		const last = getAnalytics(p.id).snapshots.at(-1)?.at || 0;
		const every = age < 3 * 86400000 ? 3 * 3600000 : age < 30 * 86400000 ? 12 * 3600000 : 7 * 86400000;
		if (now - last < every) continue;
		try {
			await syncPost(p);
			n++;
		} catch (e) {
			log(`${p.platform} ${p.slug}: ${e.message}`);
		}
	}
	return n;
};

// ------------------------------------------------------------------ baseline + diagnosis

const median = (xs) => {
	const v = xs.filter((x) => typeof x === 'number' && Number.isFinite(x)).sort((a, b) => a - b);
	return v.length ? v[Math.floor(v.length / 2)] : null;
};

/** Rolling median of the channel's last 10 published posts on that platform (excluding `exceptId`). */
export const baseline = (channel, platform, exceptId) => {
	const list = posts
		.all()
		.filter((p) => p.channel === channel && p.platform === platform && p.status === 'published' && p.id !== exceptId)
		.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0))
		.slice(0, 10)
		.map((p) => latest(p.id))
		.filter(Boolean);
	const keys = ['views', 'avgViewPct', 'skipRate', 'shares', 'saves', 'subscribersGained', 'hold3s', 'reach'];
	return {n: list.length, ...Object.fromEntries(keys.map((k) => [k, median(list.map((m) => m[k]))]))};
};

const ratio = (a, b) => (a != null && b ? a / b : null);

/** Ordered diagnosis tree (skills/animated-shorts/references/performance.md). */
export const diagnose = (p) => {
	const m = latest(p.id);
	const ageH = (Date.now() - (p.publishedAt || Date.now())) / 3600000;
	if (!m) return {verdict: 'no-data', findings: [], note: 'No metrics yet — analytics lag 24–72 h.'};
	const b = baseline(p.channel, p.platform, p.id);
	const minAge = p.platform === 'instagram' ? (p.trial ? 24 : 72) : 48;
	const early = ageH < minAge;
	const findings = [];
	const vr = ratio(m.views, b.views);
	if (b.n >= 3 && vr != null && vr >= 2) findings.push({check: 'winner', signal: `${vr.toFixed(1)}× your usual views`, action: 'Make 2–3 new stories with the same mechanic, and trial the strongest alternative hook from its batch.'});

	// 2. hook
	const skipHigh = m.skipRate != null && (b.skipRate != null ? m.skipRate > b.skipRate + 8 : m.skipRate > 45);
	const holdLow = m.hold3s != null && (b.hold3s != null ? m.hold3s < b.hold3s - 8 : m.hold3s < 70);
	if (skipHigh || holdLow)
		findings.push({
			check: 'hook',
			signal: skipHigh ? `skip rate ${m.skipRate}%${b.skipRate != null ? ` vs your ${b.skipRate}%` : ''}` : `only ${m.hold3s}% still watching at 3 s`,
			action: 'Rewrite the first 2 s: use another formula from the hook batch, put the conflict on frame 1, sharpen hookText. Re-test as a trial Reel / new Short.',
		});
	// 3. body
	const pct = m.avgViewPct;
	const target = (m.duration || 40) <= 30 ? 65 : 50;
	if (!skipHigh && !holdLow && pct != null && pct < (b.avgViewPct != null ? Math.min(b.avgViewPct - 8, target) : target - 10))
		findings.push({check: 'body', signal: `avg viewed ${Math.round(pct)}% (target ~${target}%)`, action: 'Add a re-hook at 5–8 s, move the payoff earlier, cut a filler scene.'});
	// 4. topic legibility
	if (p.platform === 'youtube' && b.n >= 3 && vr != null && vr >= 1 && (m.subscribersGained || 0) === 0 && m.views > 500)
		findings.push({check: 'legibility', signal: 'views fine but no new subscribers', action: 'Make the topic obvious: first-frame text and title as a search phrase; stay on your pillars.'});
	// 5. send signal
	const sendRate = ratio(m.shares, m.reach ?? m.views);
	const baseSend = b.shares != null && b.views ? b.shares / b.views : null;
	if (sendRate != null && baseSend != null && sendRate < baseSend * 0.6 && (pct == null || pct >= target - 10))
		findings.push({check: 'send', signal: `shares/view ${(sendRate * 100).toFixed(2)}% vs ${(baseSend * 100).toFixed(2)}% usual`, action: 'Strengthen the payoff and end with a specific "send this to…" or save CTA.'});

	let verdict = 'ok';
	if (findings.some((f) => f.check === 'winner')) verdict = 'winner';
	else if (findings.length) verdict = 'flop';
	if (early && verdict !== 'winner') verdict = 'too-early';
	return {verdict, metrics: m, baseline: b, ageHours: Math.round(ageH), findings};
};

/** Account-level originality signal (Instagram): share of reach from non-followers. */
export const accountHealth = (brandId) => withAccount(brandId, accountHealthForBrand);

const accountHealthForBrand = async () => {
	try {
		const r = await ig.fetchAccountReach({days: 14});
		const share = r.total ? r.nonFollower / r.total : null;
		return {
			nonFollowerShare: share,
			note: share != null && share < 0.2 ? 'Low non-follower reach — check originality (watermarks, reposts, near-duplicates) and post only original edits for 30 days.' : null,
			...r,
		};
	} catch (e) {
		return {error: e.message};
	}
};

export const startAnalytics = (log) => {
	setInterval(() => syncAll({log}).catch(() => {}), 3 * 3600000);
	setTimeout(() => syncAll({log}).catch(() => {}), 60000);
};
