import {createContext, useContext} from 'react';
import {loadFont} from '@remotion/google-fonts/Baloo2';

// Baloo 2 covers Latin *and* Devanagari, so Hindi scripts render with the same font.
const baloo = loadFont('normal', {
	weights: ['500', '700', '800'],
	subsets: ['latin', 'devanagari'],
});

export const FONT = baloo.fontFamily;

/** Accent colours shared by every theme. */
const ACCENTS = {
	orange: '#FF6B35',
	yellow: '#FFD23F',
	teal: '#2EC4B6',
	pink: '#FF8FAB',
	red: '#E63946',
	green: '#2BB673',
	blue: '#4D7CFE',
	purple: '#8E6CEF',
	white: '#FFFFFF',
	skin: '#FFD9B5',
	hair: '#2B2233',
};

/**
 * A palette. Components read it with usePalette(), so a theme can flip
 * outlines, text and backgrounds together.
 *   line     outlines + limbs + strokes         faceInk  eyes/brows/mouth (always dark)
 *   dark     fills of dark objects (phone, laptop)
 *   text     headline text                       card/cardText  UI cards
 */
const PAPER = {
	...ACCENTS,
	id: 'paper',
	paper: '#FFF4E0',
	paper2: '#FFE8C2',
	ink: '#1D1B2C',
	inkSoft: '#4A4766',
	line: '#1D1B2C',
	faceInk: '#1D1B2C',
	dark: '#1D1B2C',
	text: '#1D1B2C',
	textSoft: '#4A4766',
	card: '#FFFFFF',
	cardText: '#1D1B2C',
	chipBg: '#1D1B2C',
	chipText: '#FFFFFF',
	accent: '#FF6B35',
	accent2: '#FFD23F',
	shadow: 'rgba(29,27,44,0.12)',
	glow: 'rgba(255,210,63,0)',
};

export type Palette = typeof PAPER;

const MINT: Palette = {
	...PAPER,
	id: 'mint',
	paper: '#EAF4EC',
	paper2: '#D3E9D8',
	ink: '#183A2C',
	inkSoft: '#3F6656',
	line: '#183A2C',
	dark: '#183A2C',
	text: '#183A2C',
	textSoft: '#3F6656',
	chipBg: '#183A2C',
	chipText: '#F6F1E1',
	accent: '#F2A900',
	accent2: '#FF6B35',
	shadow: 'rgba(24,58,44,0.14)',
};

const NIGHT: Palette = {
	...PAPER,
	id: 'night',
	paper: '#14121F',
	paper2: '#0B0A12',
	ink: '#F3EDE2',
	inkSoft: '#A9A3BF',
	line: '#F3EDE2',
	faceInk: '#1D1B2C',
	dark: '#2A2740',
	text: '#FFFFFF',
	textSoft: '#BDB8D3',
	card: '#1F1C2E',
	cardText: '#FFFFFF',
	chipBg: '#FF6B35',
	chipText: '#FFFFFF',
	accent: '#FF8A3D',
	accent2: '#7AA2FF',
	shadow: 'rgba(0,0,0,0.45)',
	glow: 'rgba(255,138,61,0.35)',
};

export const PALETTES: Record<string, Palette> = {paper: PAPER, mint: MINT, night: NIGHT};
export type ThemeId = 'paper' | 'mint' | 'night';
export type CaptionStyle = 'karaoke' | 'story' | 'highlight' | 'keyword';

/** Default caption style + music per theme (a story can override both). */
export const THEME_DEFAULTS: Record<ThemeId, {caption: CaptionStyle; music: string}> = {
	paper: {caption: 'karaoke', music: 'music/marimba-loop.wav'},
	mint: {caption: 'keyword', music: 'music/pluck-loop.wav'},
	night: {caption: 'highlight', music: 'music/pulse-loop.wav'},
};

/** Static paper palette, kept for code that doesn't need theming. */
export const C = PAPER;

export const PaletteCtx = createContext<Palette>(PAPER);
export const usePalette = () => useContext(PaletteCtx);

// Canvas + safe areas for a 9:16 Short.
export const W = 1080;
export const H = 1920;
/** Everything important stays above this line; captions sit below it. */
export const STAGE_BOTTOM = 1250;
export const CAPTION_Y = 1370;
