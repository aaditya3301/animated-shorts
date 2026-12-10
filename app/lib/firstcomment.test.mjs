// Offline tests for firstcomment.mjs. No network, no data files.
// Run from the repo root: node app/lib/firstcomment.test.mjs
import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {COMMENT_WINDOW_MS, FAILURE_RETRY_MS, MAX_FAILURES, NOT_PUBLIC_RETRY_MS, commentDue, processPendingComments} from './firstcomment.mjs';

const T0 = 1_800_000_000_000; // the video's publish time
const post = (over = {}) => ({id: 'p1', platform: 'youtube', status: 'published', remoteId: 'vid1', firstComment: 'Which task are you doing now?', scheduledAt: T0, publishedAt: T0, ...over});

const rig = (initial, {privacy = 'public', commentError = null} = {}) => {
	const list = initial.map((p) => ({...p}));
	const calls = {stats: 0, comment: [], log: []};
	const posts = {
		all: () => list,
		update: (id, patch) => Object.assign(list.find((p) => p.id === id), patch),
	};
	const yt = {
		fetchStats: async (ids) => {
			calls.stats++;
			return Object.fromEntries(ids.map((id) => [id, {privacyStatus: privacy}]));
		},
		postComment: async (id, text) => {
			if (commentError) throw new Error(commentError);
			calls.comment.push([id, text]);
			return {commentId: 'c1'};
		},
	};
	return {list, calls, posts, yt, log: (id, line) => calls.log.push(line)};
};
const run = (r, now) => processPendingComments({posts: r.posts, yt: r.yt, now, log: r.log});

describe('first comment on YouTube', () => {
	test('which posts are due', () => {
		assert.equal(commentDue(post(), T0), true);
		assert.equal(commentDue(post({commentPending: true}), T0), true);
		assert.equal(commentDue(post({status: 'queued-on-platform'}), T0), false, 'still private');
		assert.equal(commentDue(post({platform: 'instagram'}), T0), false);
		assert.equal(commentDue(post({firstComment: ''}), T0), false);
		assert.equal(commentDue(post({commentId: 'c0'}), T0), false);
		assert.equal(commentDue(post({commentPending: false}), T0), false);
		assert.equal(commentDue(post({commentNextTryAt: T0 + 5000}), T0), false, 'waiting for the next try');
	});

	test('waits while the video is still private', async () => {
		const r = rig([post()], {privacy: 'private'});
		await run(r, T0 + 1000);
		assert.deepEqual(r.calls.comment, []);
		assert.equal(r.list[0].commentNextTryAt, T0 + 1000 + NOT_PUBLIC_RETRY_MS);
		await run(r, T0 + 2000); // too soon: not even checked again
		assert.equal(r.calls.stats, 1);
	});

	test('posts the comment once the video is public, and only once', async () => {
		const r = rig([post()]);
		await run(r, T0 + 1000);
		assert.deepEqual(r.calls.comment, [['vid1', 'Which task are you doing now?']]);
		assert.equal(r.list[0].commentId, 'c1');
		assert.equal(r.list[0].commentPending, false);
		await run(r, T0 + 600_000);
		assert.equal(r.calls.comment.length, 1);
	});

	test('retries a failed comment, then gives up after MAX_FAILURES', async () => {
		const r = rig([post()], {commentError: 'forbidden'});
		let now = T0 + 1000;
		for (let i = 0; i < MAX_FAILURES + 2; i++) {
			await run(r, now);
			now += FAILURE_RETRY_MS + 1;
		}
		assert.equal(r.list[0].commentTries, MAX_FAILURES);
		assert.equal(r.list[0].commentPending, false);
		assert.equal(r.list[0].commentError, 'forbidden');
		assert.match(r.calls.log.at(-1), /Giving up/);
	});

	test('a status-check failure does not count as a comment failure', async () => {
		const r = rig([post()]);
		r.yt.fetchStats = async () => {
			throw new Error('network down');
		};
		await run(r, T0 + 1000);
		assert.equal(r.list[0].commentTries, undefined);
		assert.equal(r.list[0].commentNextTryAt, T0 + 1000 + FAILURE_RETRY_MS);
	});

	test('gives up when the video never became public', async () => {
		const r = rig([post()], {privacy: 'private'});
		await run(r, T0 + COMMENT_WINDOW_MS + 1);
		assert.equal(r.list[0].commentPending, false);
		assert.equal(r.calls.stats, 0);
		assert.match(r.calls.log[0], /by hand/);
	});
});
