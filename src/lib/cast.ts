import type {Look} from './Character';

/**
 * Named characters. A channel can adopt a few of these as its recurring cast, or a
 * story can define its own look inline. Keep neighbouring characters visually
 * distinct: different hair silhouette, shirt colour and head shape.
 */
export const CAST = {
	ravi: {desc: 'young guy, tuft of hair, orange tee — the default everyman', look: {hair: 'tuft', shirt: '#FF6B35'}},
	meera: {desc: 'young woman, bob cut, teal top, bindi', look: {hair: 'bob', shirt: '#2EC4B6', bindi: true, headShape: 2.1, hairColor: '#2B2233'}},
	arjun: {desc: 'student, spiky hair, blue hoodie, glasses', look: {hair: 'spiky', shirt: '#4D7CFE', glasses: true}},
	priya: {desc: 'young woman, long hair, pink top', look: {hair: 'long', shirt: '#FF8FAB', skin: '#F2C29B', blush: true}},
	dadi: {desc: 'grandmother, bun, purple saree-coloured top, glasses', look: {hair: 'bun', hairColor: '#D9D4CF', shirt: '#8E6CEF', glasses: true, skin: '#EBB98F', headShape: 2.0}},
	dadu: {desc: 'grandfather, bald, white moustache, beige kurta', look: {hair: 'bald', mustache: true, hairColor: '#ECE7E1', shirt: '#E9D8B4', skin: '#E2AE84', headShape: 2.3, headW: 1.05}},
	boss: {desc: 'office boss, side parting, full beard, navy shirt, square head', look: {hair: 'side', beard: 'full', shirt: '#2D3A64', headShape: 2.6, headW: 1.08, body: 1.15}},
	kid: {desc: 'small kid, curly hair, yellow tee (use scale ~0.65)', look: {hair: 'curly', shirt: '#FFD23F', skin: '#F7CFA6', headW: 1.08, headH: 1.04}},
	sam: {desc: 'friend, cap, green tee, stubble', look: {hair: 'tuft', hat: 'cap', hatColor: '#E63946', shirt: '#2BB673', beard: 'stubble', skin: '#D9A27A'}},
	neha: {desc: 'professional, long hair, red blazer', look: {hair: 'long', hairColor: '#4A2E2A', shirt: '#E63946', skin: '#F0C7A2'}},
	inventor: {desc: 'old-timey inventor, fedora, moustache, brown vest (origin stories)', look: {hair: 'bald', hat: 'fedora', hatColor: '#5B4636', mustache: true, shirt: '#8B5E3C', headShape: 2.4}},
	singh: {desc: 'turban, full beard, orange kurta', look: {hair: 'bald', hat: 'turban', hatColor: '#F2A900', beard: 'full', shirt: '#FF6B35', skin: '#E0A982'}},
} satisfies Record<string, {desc: string; look: Look}>;

export type CastName = keyof typeof CAST;
