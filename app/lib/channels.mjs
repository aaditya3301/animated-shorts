// Channel profiles: one per brand/niche. Drive the prompts, look, voice and posting.
import fs from 'node:fs';
import path from 'node:path';
import {dataFile, readJson, writeJson} from './store.mjs';

const DIR = dataFile('channels');
export const THEMES = ['paper', 'mint', 'night'];
export const CAPTIONS = ['karaoke', 'story', 'highlight', 'keyword'];
export const FORMATS = ['story', 'origin', 'life-hack', 'explainer', 'myth-vs-fact', 'list', 'experiment', 'build'];
/** Voice ids: 'el:<id>' = ElevenLabs, '*Neural' = edge-tts, anything else = Kokoro. */
export const engineFor = (id) => (String(id || '').startsWith('el:') ? 'elevenlabs' : /Neural$/.test(String(id || '')) ? 'edge' : 'kokoro');

export const DEFAULT_CHANNEL = {
	id: 'main',
	name: 'My channel',
	niche: 'everyday life hacks and productivity for students and young professionals in India',
	audience: '18–28 year olds, students and early-career, mostly India, English + Hinglish',
	language: 'en',
	tone: 'friendly, punchy, a little funny; talks like a smart older sibling',
	bannedPhrases: [],
	pillars: ['study & focus', 'money basics', 'habits', 'surprising origins of everyday things'],
	formats: ['story', 'life-hack', 'origin', 'myth-vs-fact'],
	theme: 'paper',
	captionStyle: 'karaoke',
	cast: ['ravi', 'meera'],
	voice: {engine: '', name: '', speed: 1.05}, // empty name = the default voice from Settings
	cta: {keyword: '', dmMessage: ''},
	posting: {
		slots: ['11:00', '19:00'],
		timezone: 'Asia/Kolkata',
		youtube: {enabled: true, madeForKids: false, syntheticMedia: false, categoryId: '27'},
		instagram: {enabled: true, trial: null, shareToFeed: true, aiLabel: true},
		requireApproval: true,
	},
	autopilot: {enabled: false, at: '02:00', count: 1},
	commentDm: {enabled: false, rules: []},
};

const clean = (c) => {
	const out = {...DEFAULT_CHANNEL, ...c};
	out.id = String(out.id || 'main').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 30) || 'main';
	if (!THEMES.includes(out.theme)) out.theme = 'paper';
	if (!CAPTIONS.includes(out.captionStyle)) out.captionStyle = 'karaoke';
	out.language = out.language === 'hi' ? 'hi' : 'en';
	out.posting = {...DEFAULT_CHANNEL.posting, ...(c.posting || {})};
	out.posting.youtube = {...DEFAULT_CHANNEL.posting.youtube, ...(c.posting?.youtube || {})};
	out.posting.instagram = {...DEFAULT_CHANNEL.posting.instagram, ...(c.posting?.instagram || {})};
	out.autopilot = {...DEFAULT_CHANNEL.autopilot, ...(c.autopilot || {})};
	out.commentDm = {...DEFAULT_CHANNEL.commentDm, ...(c.commentDm || {})};
	return out;
};

export const listChannels = () => {
	if (!fs.existsSync(DIR)) saveChannel(DEFAULT_CHANNEL);
	const list = fs
		.readdirSync(DIR)
		.filter((f) => f.endsWith('.json'))
		.map((f) => readJson(path.join(DIR, f)))
		.filter(Boolean)
		.map(clean);
	return list.length ? list : [saveChannel(DEFAULT_CHANNEL)];
};

export const getChannel = (id) => {
	const c = readJson(path.join(DIR, `${id}.json`));
	return c ? clean(c) : listChannels()[0];
};

export const saveChannel = (c) => {
	const ch = clean(c);
	writeJson(path.join(DIR, `${ch.id}.json`), ch);
	return ch;
};

export const deleteChannel = (id) => fs.rmSync(path.join(DIR, `${id}.json`), {force: true});

export const researchFile = (id) => dataFile('research', `${id}.md`);
export const getResearch = (id) => {
	try {
		return fs.readFileSync(researchFile(id), 'utf8');
	} catch {
		return '';
	}
};

/** Compact text block that goes into every Claude prompt for this channel. */
export const channelBrief = (c) =>
	[
		`Channel: ${c.name}`,
		`Niche: ${c.niche}`,
		`Audience: ${c.audience}`,
		`Language: ${c.language === 'hi' ? 'Hindi/Hinglish (Devanagari, English loan-words in Latin)' : 'English'}`,
		`Tone: ${c.tone}`,
		c.bannedPhrases?.length ? `Never say: ${c.bannedPhrases.join('; ')}` : '',
		`Pillars: ${c.pillars.join(' · ')}`,
		`Visual identity: theme "${c.theme}", captions "${c.captionStyle}", recurring cast: ${c.cast.join(', ') || 'none'}`,
	]
		.filter(Boolean)
		.join('\n');
