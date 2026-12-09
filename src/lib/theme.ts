import {loadFont} from '@remotion/google-fonts/Baloo2';

// Baloo 2 covers Latin *and* Devanagari, so Hindi scripts render with the same font.
const baloo = loadFont('normal', {
	weights: ['500', '700', '800'],
	subsets: ['latin', 'devanagari'],
});

export const FONT = baloo.fontFamily;

export const C = {
	paper: '#FFF4E0',
	paper2: '#FFE8C2',
	ink: '#1D1B2C',
	inkSoft: '#4A4766',
	orange: '#FF6B35',
	yellow: '#FFD23F',
	teal: '#2EC4B6',
	pink: '#FF8FAB',
	red: '#E63946',
	green: '#2BB673',
	blue: '#4D7CFE',
	white: '#FFFFFF',
	skin: '#FFD9B5',
	hair: '#2B2233',
};

// Canvas + safe areas for a 9:16 Short.
export const W = 1080;
export const H = 1920;
/** Everything important stays above this line; captions sit below it. */
export const STAGE_BOTTOM = 1250;
export const CAPTION_Y = 1370;
