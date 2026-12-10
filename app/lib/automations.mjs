// Background automations: comment-keyword → DM (Instagram, polling) and the nightly autopilot.
import {dataFile, readJson, writeJson} from './store.mjs';
import {getChannel, listChannels} from './channels.mjs';
import {posts, readPackage} from './publish.mjs';
import {enqueue, ideas} from './jobs.mjs';
import {slugify} from './stories.mjs';
import {hmIn, ymdIn} from './schedule.mjs';
import * as ig from './platforms/instagram.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from '../../scripts/config.mjs';

// ------------------------------------------------------------------ comment keyword → DM

const DM_LOG = dataFile('dm-log.json');
export const dmLog = () => readJson(DM_LOG, []);

const matches = (text, keyword) => new RegExp(`(^|[^\\p{L}\\p{N}])${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}\\p{N}]|$)`, 'iu').test(text || '');

export const pollComments = async ({log = () => {}} = {}) => {
	const st = await ig.status();
	if (!st.connected) return 0;
	const enabled = listChannels().filter((c) => c.commentDm.enabled);
	if (!enabled.length) return 0;
	const done = dmLog();
	const seen = new Set(done.map((d) => d.commentId));
	const weekAgo = Date.now() - 6.5 * 86400000;
	const myPosts = posts.all().filter((p) => p.platform === 'instagram' && p.status === 'published' && p.remoteId && (p.publishedAt || 0) > weekAgo);
	let sent = 0;
	for (const p of myPosts) {
		const channel = getChannel(p.channel);
		if (!channel.commentDm.enabled) continue;
		const pkg = readPackage(p.slug);
		const rules = [...(pkg.dm?.keyword && pkg.dm?.message ? [{keyword: pkg.dm.keyword, message: pkg.dm.message}] : []), ...(channel.commentDm.rules || [])].filter((r) => r.keyword && r.message);
		if (!rules.length) continue;
		let comments = [];
		try {
			comments = await ig.listComments(p.remoteId);
		} catch (e) {
			log(`comments ${p.slug}: ${e.message}`);
			continue;
		}
		for (const c of comments) {
			if (seen.has(c.id)) continue;
			const rule = rules.find((r) => matches(c.text, r.keyword));
			if (!rule) continue;
			const entry = {commentId: c.id, postId: p.id, slug: p.slug, username: c.username, keyword: rule.keyword, at: Date.now()};
			try {
				await ig.privateReply({commentId: c.id, text: rule.message});
				entry.status = 'sent';
				sent++;
			} catch (e) {
				entry.status = 'failed';
				entry.error = e.message;
			}
			done.push(entry);
			seen.add(c.id);
			writeJson(DM_LOG, done.slice(-5000));
		}
	}
	return sent;
};

// ------------------------------------------------------------------ autopilot ("graveyard shift")

const AP_STATE = dataFile('autopilot.json');

export const autopilotTick = () => {
	const state = readJson(AP_STATE, {});
	for (const c of listChannels()) {
		if (!c.autopilot.enabled) continue;
		const tz = c.posting.timezone;
		const today = ymdIn(Date.now(), tz);
		if (state[c.id] === today) continue;
		if (hmIn(Date.now(), tz) < c.autopilot.at) continue;
		state[c.id] = today;
		writeJson(AP_STATE, state);
		const inbox = ideas
			.all()
			.filter((i) => i.channel === c.id && i.status === 'inbox')
			.sort((a, b) => (b.score || 0) - (a.score || 0));
		if (inbox.length < c.autopilot.count) enqueue({type: 'ideas', title: `Ideas for ${c.name}`, input: {channel: c.id, count: 12}});
		for (const idea of inbox.slice(0, c.autopilot.count)) {
			const slug = slugify(idea.title || idea.idea);
			fs.mkdirSync(path.join(ROOT, 'src', 'stories', slug), {recursive: true});
			ideas.update(idea.id, {status: 'used', slug});
			enqueue({
				type: 'create',
				slug,
				title: idea.title,
				input: {channel: c.id, idea: `${idea.title}. ${idea.idea} Suggested hook: "${idea.hook}" (${idea.hookFormula}).`, format: idea.format, lang: c.language, seconds: 45, autopilot: true, ideaId: idea.id},
			});
		}
	}
};

export const startAutomations = (log) => {
	setInterval(() => pollComments({log}).catch((e) => log(`dm: ${e.message}`)), 10 * 60000);
	setInterval(() => {
		try {
			autopilotTick();
		} catch (e) {
			log(`autopilot: ${e.message}`);
		}
	}, 60000);
};
