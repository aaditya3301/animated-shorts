// First comment on a YouTube video.
// A video uploaded with a future publish time is private until then, and YouTube refuses comments on private
// videos (HTTP 403 "forbidden"). So the comment waits: once the scheduled time has passed and YouTube reports
// the video as public, it is posted. Called from the scheduler tick in publish.mjs.

import {withAccount} from './account.mjs';

export const COMMENT_WINDOW_MS = 2 * 3600_000; // give up this long after the video should have gone public
export const NOT_PUBLIC_RETRY_MS = 60_000;
export const FAILURE_RETRY_MS = 2 * 60_000;
export const MAX_FAILURES = 5; // commentThreads.insert costs 50 quota units, so don't hammer it

export const commentDue = (p, now = Date.now()) =>
	p.platform === 'youtube' && p.status === 'published' && !!p.firstComment && !p.commentId && p.commentPending !== false && now >= (p.commentNextTryAt || 0);

/**
 * posts: the posts collection ({all, update}); yt: {fetchStats, postComment}; log(id, line).
 * Posts created before this existed have no `commentPending` flag and are treated as pending.
 */
export const processPendingComments = async ({posts, yt, now = Date.now(), log = () => {}}) => {
	for (const p of posts.all().filter((x) => commentDue(x, now))) await withAccount(p.channel, () => handle(p));

	async function handle(p) {
		if (now - (p.publishedAt || p.scheduledAt || now) > COMMENT_WINDOW_MS) {
			posts.update(p.id, {commentPending: false, commentError: p.commentError || 'Gave up: the video was not public within 2 hours of its publish time.'});
			log(p.id, 'First comment skipped: the video was not public in time. Post it by hand in YouTube Studio.');
			return;
		}
		let stats;
		try {
			stats = (await yt.fetchStats([p.remoteId]))[p.remoteId];
		} catch (e) {
			posts.update(p.id, {commentNextTryAt: now + FAILURE_RETRY_MS});
			log(p.id, `First comment: could not check the video yet (${e.message}); will retry.`);
			return;
		}
		if (stats?.privacyStatus !== 'public') {
			posts.update(p.id, {commentNextTryAt: now + NOT_PUBLIC_RETRY_MS});
			return;
		}
		try {
			const {commentId} = await yt.postComment(p.remoteId, p.firstComment);
			posts.update(p.id, {commentId, commentPending: false, commentError: null});
			log(p.id, 'First comment posted.');
		} catch (e) {
			const tries = (p.commentTries || 0) + 1;
			const done = tries >= MAX_FAILURES;
			posts.update(p.id, {commentTries: tries, commentError: e.message, commentNextTryAt: now + FAILURE_RETRY_MS, ...(done && {commentPending: false})});
			log(p.id, `First comment failed (${tries}/${MAX_FAILURES}): ${e.message}${done ? ' Giving up: post it by hand in YouTube Studio.' : ''}`);
		}
	}
};
