// Publish queue: approved videos → scheduled posts → YouTube / Instagram.
// YouTube posts upload right away with publishAt (YouTube releases them even if this PC is off).
// Instagram can't be scheduled via the API, so those publish when their slot arrives (app must be running).
import crypto from 'node:crypto';
import {EventEmitter} from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from '../../scripts/config.mjs';
import {collection, readJson} from './store.mjs';
import {getChannel, listChannels} from './channels.mjs';
import {withAccount} from './account.mjs';
import {nextSlot} from './schedule.mjs';
import * as yt from './platforms/youtube.mjs';
import {processPendingComments} from './firstcomment.mjs';
import * as ig from './platforms/instagram.mjs';
import {openTunnel} from './tunnel.mjs';

export const posts = collection('posts');
export const pubEvents = new EventEmitter();
pubEvents.setMaxListeners(50);

const videoFile = (slug) => path.join(ROOT, 'out', `${slug}.mp4`);
export const readPackage = (slug) => readJson(path.join(ROOT, 'src', 'stories', slug, 'package.json'), {});

// ------------------------------------------------------------------ public URL for Instagram (temporary tunnel)

const publicTokens = new Map(); // token -> absolute file path
export const publicFileFor = (token) => publicTokens.get(token) || null;
let serverPort = 4321;
export const setServerPort = (p) => (serverPort = p);

const publicUrlFor = async (file) => {
	const token = crypto.randomBytes(18).toString('hex');
	publicTokens.set(token, file);
	const tunnel = await openTunnel(serverPort);
	return {
		url: `${tunnel.url}/public/${token}.mp4`,
		close: () => {
			publicTokens.delete(token);
			tunnel.close();
		},
	};
};

// ------------------------------------------------------------------ scheduling

const takenTimes = (channel, platform) =>
	posts
		.all()
		.filter((p) => p.channel === channel && p.platform === platform && ['scheduled', 'uploading', 'publishing', 'published', 'queued-on-platform'].includes(p.status))
		.map((p) => p.scheduledAt || p.publishedAt)
		.filter(Boolean);

/**
 * Approve a rendered video and schedule it.
 * when: 'next' (next free slot) | 'now' | epoch ms
 */
export const schedule = ({slug, channel: channelId = 'main', platforms = ['youtube', 'instagram'], when = 'next', meta = {}}) => {
	if (!fs.existsSync(videoFile(slug))) throw Object.assign(new Error('Render the video first.'), {code: 400});
	const channel = getChannel(channelId);
	const pkg = readPackage(slug);
	const created = [];
	for (const platform of platforms) {
		if (!['youtube', 'instagram'].includes(platform)) continue;
		if (posts.all().some((p) => p.slug === slug && p.platform === platform && !['failed', 'cancelled'].includes(p.status))) continue;
		const at = when === 'now' ? Date.now() : typeof when === 'number' ? when : nextSlot({slots: channel.posting.slots, tz: channel.posting.timezone, taken: takenTimes(channel.id, platform)});
		const m = meta[platform] || {};
		const base = platform === 'youtube' ? pkg.youtube || {} : pkg.instagram || {};
		created.push(
			posts.insert({
				slug,
				channel: channel.id,
				platform,
				status: 'scheduled',
				scheduledAt: at,
				title: m.title ?? base.title ?? slug,
				caption: platform === 'youtube' ? m.description ?? base.description ?? '' : m.caption ?? base.caption ?? '',
				tags: m.tags ?? base.tags ?? [],
				firstComment: m.firstComment ?? base.firstComment ?? '',
				trial: platform === 'instagram' ? (m.trial !== undefined ? m.trial : base.trial ?? channel.posting.instagram.trial) : null,
				options: platform === 'youtube' ? {...channel.posting.youtube, ...(m.options || {})} : {...channel.posting.instagram, coverOffsetMs: base.coverOffsetMs, ...(m.options || {})},
				attempts: 0,
			}),
		);
	}
	pubEvents.emit('change');
	tick();
	return created;
};

export const cancelPost = (id) => {
	const p = posts.get(id);
	if (!p) return null;
	if (!['scheduled', 'failed'].includes(p.status)) throw Object.assign(new Error(`Can't cancel a post that is ${p.status}.`), {code: 409});
	const r = posts.update(id, {status: 'cancelled'});
	pubEvents.emit('change');
	return r;
};

export const retryPost = (id) => {
	const r = posts.update(id, {status: 'scheduled', error: null, scheduledAt: Math.max(Date.now(), posts.get(id)?.scheduledAt || 0)});
	pubEvents.emit('change');
	tick();
	return r;
};

export const reschedule = (id, at) => {
	const p = posts.get(id);
	if (!p || p.status !== 'scheduled') throw Object.assign(new Error('Only scheduled posts can be moved.'), {code: 409});
	const r = posts.update(id, {scheduledAt: at});
	pubEvents.emit('change');
	return r;
};

// ------------------------------------------------------------------ worker

let busy = false;
const logPost = (id, line) => pubEvents.emit('log', {id, line: `[${new Date().toLocaleTimeString('en-GB', {hour12: false})}] ${line}`});

const publishYouTube = async (p) => {
	const o = p.options || {};
	const future = p.scheduledAt > Date.now() + 2 * 60000;
	const r = await yt.upload({
		file: videoFile(p.slug),
		title: p.title,
		description: p.caption,
		tags: p.tags,
		categoryId: o.categoryId || '27',
		privacyStatus: future ? 'private' : 'public',
		publishAt: future ? new Date(p.scheduledAt).toISOString() : null,
		madeForKids: !!o.madeForKids,
		containsSyntheticMedia: !!o.syntheticMedia,
		onProgress: (f) => posts.update(p.id, {progress: Math.round(f * 100)}),
	});
	// A scheduled video is private until its publish time and YouTube refuses comments on private videos,
	// so for those the comment is posted later by processPendingComments (see firstcomment.mjs).
	let commentId = null;
	if (p.firstComment && future) {
		logPost(p.id, 'First comment will be posted once the video goes public.');
	} else if (p.firstComment) {
		try {
			commentId = (await yt.postComment(r.videoId, p.firstComment)).commentId;
		} catch (e) {
			logPost(p.id, `First comment failed (will retry): ${e.message}`);
		}
	}
	return {remoteId: r.videoId, url: r.url, status: future ? 'queued-on-platform' : 'published', publishedAt: future ? null : Date.now(), commentId, commentPending: !!p.firstComment && !commentId};
};

const publishInstagram = async (p) => {
	const o = p.options || {};
	const r = await ig.publishReel({
		file: videoFile(p.slug),
		caption: p.caption,
		shareToFeed: o.shareToFeed !== false,
		thumbOffsetMs: o.coverOffsetMs ?? undefined,
		isAiGenerated: !!o.aiLabel,
		trial: p.trial || null,
		publicUrlFor,
		onStatus: (s) => logPost(p.id, s),
	});
	return {remoteId: r.mediaId, url: r.permalink, status: 'published', publishedAt: Date.now()};
};

export const tick = async () => {
	if (busy) return;
	busy = true;
	try {
		for (;;) {
			const now = Date.now();
			const due = posts
				.all()
				.filter((p) => p.status === 'scheduled' && (p.platform === 'youtube' || p.scheduledAt <= now))
				.sort((a, b) => a.scheduledAt - b.scheduledAt)[0];
			if (!due) break;
			posts.update(due.id, {status: due.platform === 'youtube' ? 'uploading' : 'publishing', attempts: (due.attempts || 0) + 1, error: null});
			pubEvents.emit('change');
			logPost(due.id, `${due.platform}: publishing "${due.title}"`);
			try {
				const res = await withAccount(due.channel, () => (due.platform === 'youtube' ? publishYouTube(due) : publishInstagram(due)));
				posts.update(due.id, {...res, progress: 100});
				logPost(due.id, `${due.platform}: ${res.status} ${res.url || ''}`);
			} catch (e) {
				posts.update(due.id, {status: 'failed', error: e.message});
				logPost(due.id, `${due.platform}: failed — ${e.message}`);
			}
			pubEvents.emit('change');
		}
		// YouTube posts scheduled on the platform become "published" once their time passes
		for (const p of posts.all().filter((x) => x.status === 'queued-on-platform' && x.scheduledAt <= Date.now())) {
			posts.update(p.id, {status: 'published', publishedAt: p.scheduledAt});
			pubEvents.emit('change');
		}
		await processPendingComments({posts, yt, log: logPost});
	} finally {
		busy = false;
	}
};

export const startScheduler = () => {
	setInterval(() => tick().catch(() => {}), 30000);
	setTimeout(() => tick().catch(() => {}), 3000);
	// keep the Instagram token fresh (refreshes when < 15 days left)
	const refreshAll = () => {
		for (const c of listChannels()) withAccount(c.id, () => Promise.resolve().then(() => ig.refreshIfNeeded())).catch(() => {});
	};
	setInterval(refreshAll, 6 * 3600000);
	setTimeout(refreshAll, 10000);
};

/** One brand's YouTube + Instagram connection. */
export const brandAccounts = (brandId) => withAccount(brandId, async () => ({youtube: await yt.status(), instagram: await ig.status()}));

/** Every brand's connections, plus whether the shared Google OAuth client is set up. */
export const accounts = async () => {
	const brands = [];
	for (const c of listChannels()) brands.push({id: c.id, name: c.name, ...(await brandAccounts(c.id))});
	return {brands, youtubeClient: brands[0]?.youtube?.configured ?? false, dryRun: yt.DRY_RUN || ig.DRY_RUN};
};
