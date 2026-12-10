// Offline tests for the "pick the next idea" step of the one-click Generate flow.
// Uses throwaway data and stories folders; Claude is never called (the research and ideas steps are stubbed).
// Run from the repo root: node app/lib/jobs.pick.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {after, beforeEach, describe, test} from 'node:test';

const REAL_DATA = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..', 'data');
const SANDBOX = fs.mkdtempSync(path.join(os.tmpdir(), 'pick-test-'));
process.env.SHORTS_DATA_DIR = path.join(SANDBOX, 'data');
process.env.SHORTS_STORIES_DIR = path.join(SANDBOX, 'stories');
fs.mkdirSync(process.env.SHORTS_STORIES_DIR, {recursive: true});

const {_steps, ideas} = await import('./jobs.mjs');
const {researchFile} = await import('./channels.mjs');
const steps = _steps();
const realIdeas = steps.ideas;
const realResearch = steps.research;

const idea = (over = {}) => ({channel: 'main', status: 'inbox', title: 'Untitled idea', idea: 'A short story.', format: 'story', hook: 'A hook.', hookFormula: 'The Statistic', score: 20, ...over});
const job = () => ({id: 'job1', input: {channel: 'main'}, log: [], createdAt: Date.now()});
const calls = {research: 0, ideas: 0};
const stubRefill = (titles) => {
	steps.research = async (j) => {
		calls.research++;
		fs.mkdirSync(path.dirname(researchFile(j.input.channel)), {recursive: true});
		fs.writeFileSync(researchFile(j.input.channel), '# research');
	};
	steps.ideas = async () => {
		calls.ideas++;
		titles.forEach((t, i) => ideas.insert(idea({title: t, score: 30 - i})));
	};
};

beforeEach(() => {
	for (const i of ideas.all()) ideas.remove(i.id);
	fs.rmSync(process.env.SHORTS_STORIES_DIR, {recursive: true, force: true});
	fs.mkdirSync(process.env.SHORTS_STORIES_DIR, {recursive: true});
	fs.rmSync(path.join(SANDBOX, 'data', 'research'), {recursive: true, force: true});
	calls.research = 0;
	calls.ideas = 0;
	steps.ideas = async () => assert.fail('ideas must not be generated while the inbox has ideas');
	steps.research = async () => assert.fail('research must not run while the inbox has ideas');
});
after(() => {
	for (const s of ['alpha-thing', 'beta-thing', 'fresh-best', 'fresh-second', 'new-one']) assert.ok(!fs.existsSync(path.join(REAL_DATA, 'stories', `${s}.json`)), `test meta leaked into the real data folder: ${s}`);
	steps.ideas = realIdeas;
	steps.research = realResearch;
	fs.rmSync(SANDBOX, {recursive: true, force: true});
});

describe('Generate: pick the next idea', () => {
	test('takes the highest-scored inbox idea and marks it used', async () => {
		ideas.insert(idea({title: 'Low one', score: 21}));
		ideas.insert(idea({title: 'The Tomato That Fixed Studying', score: 31, format: 'origin', hook: 'Tomato hook.'}));
		ideas.insert(idea({title: 'Archived star', score: 40, status: 'archived'}));
		ideas.insert(idea({title: 'Other channel star', score: 39, channel: 'other'}));
		const j = job();
		await steps.pick(j);
		assert.equal(j.title, 'The Tomato That Fixed Studying');
		assert.equal(j.slug, 'tomato-that-fixed-studying');
		assert.ok(fs.existsSync(path.join(process.env.SHORTS_STORIES_DIR, j.slug)), 'story folder created');
		assert.equal(j.input.format, 'origin');
		assert.equal(j.input.seconds, 45);
		assert.match(j.input.idea, /^The Tomato That Fixed Studying\. A short story\. Suggested hook: "Tomato hook\." \(The Statistic\)\.$/);
		const used = ideas.all().find((i) => i.title === 'The Tomato That Fixed Studying');
		assert.equal(used.status, 'used');
		assert.equal(used.slug, j.slug);
		assert.equal(ideas.all().filter((i) => i.status === 'inbox' && i.channel === 'main').length, 1);
		assert.ok(j.log.some((l) => /1 idea\(s\) left/.test(l)));
	});

	test('successive picks walk down the list and never reuse an idea', async () => {
		ideas.insert(idea({title: 'Alpha thing', score: 25}));
		ideas.insert(idea({title: 'Beta thing', score: 27}));
		const a = job();
		const b = job();
		await steps.pick(a);
		await steps.pick(b);
		assert.equal(a.title, 'Beta thing');
		assert.equal(b.title, 'Alpha thing');
		assert.notEqual(a.slug, b.slug);
	});

	test('an empty inbox triggers research once, then new ideas, then picks the best new one', async () => {
		stubRefill(['Fresh best', 'Fresh second']);
		const j = job();
		await steps.pick(j);
		assert.deepEqual(calls, {research: 1, ideas: 1});
		assert.equal(j.title, 'Fresh best');
		assert.ok(j.log.some((l) => /inbox is empty/.test(l)));
		// the second video uses the remaining new idea without asking for more
		steps.ideas = async () => assert.fail('no second refill needed');
		const k = job();
		await steps.pick(k);
		assert.equal(k.title, 'Fresh second');
		assert.deepEqual(calls, {research: 1, ideas: 1});
	});

	test('skips research when it already exists', async () => {
		fs.mkdirSync(path.dirname(researchFile('main')), {recursive: true});
		fs.writeFileSync(researchFile('main'), '# existing');
		stubRefill(['New one']);
		await steps.pick(job());
		assert.deepEqual(calls, {research: 0, ideas: 1});
	});

	test('fails clearly when no ideas can be made', async () => {
		stubRefill([]);
		await assert.rejects(steps.pick(job()), /No ideas are available/);
	});
});
