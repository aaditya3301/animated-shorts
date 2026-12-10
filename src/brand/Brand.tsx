import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Character} from '../lib/Character';
import type {CastName} from '../lib/cast';
import {At, Bulb, Books, Coins, Sparkle, StickyNote} from '../lib/props';
import {Paper} from '../lib/Shell';
import {FONT, PALETTES, PaletteCtx} from '../lib/theme';
import type {ThemeId} from '../lib/theme';

/**
 * Channel brand kit: a square profile picture (800x800) and a channel banner (2048x1152),
 * drawn with the same cast, props and palettes as the videos.
 *   npm run brand -- "My Channel Name"
 * Keep the logo inside the central circle (platforms crop avatars round) and the banner text
 * inside the 1235x338 safe area (x 406-1641, y 407-745) so it survives every device.
 */
export type BrandProps = {
	name: string;
	tagline: string;
	theme: ThemeId;
	left: CastName;
	right: CastName;
};

export const brandDefaults: BrandProps = {
	name: 'Your Channel Name',
	tagline: 'Tiny animated stories · a new Short every day',
	theme: 'paper',
	left: 'ravi',
	right: 'meera',
};

const palette = (theme: ThemeId) => PALETTES[theme] ?? PALETTES.paper;

/** Profile picture: a glowing idea bulb with a "+1" badge. Reads at 98 px. */
export const BrandLogo: React.FC<BrandProps> = ({theme}) => {
	const P = palette(theme);
	const cx = 400;
	const cy = 353;
	const rays = [-150, -120, -90, -60, -30].map((deg) => {
		const a = (deg * Math.PI) / 180;
		return {x1: cx + Math.cos(a) * 215, y1: cy + Math.sin(a) * 215, x2: cx + Math.cos(a) * 275, y2: cy + Math.sin(a) * 275};
	});
	return (
		<PaletteCtx.Provider value={P}>
			<AbsoluteFill style={{background: `radial-gradient(circle at 50% 38%, ${P.orange}, ${P.accent} 70%)`}}>
				<svg viewBox="0 0 800 800" width={800} height={800} style={{position: 'absolute', inset: 0}}>
					{rays.map((r, i) => (
						<line key={i} {...r} stroke={P.ink} strokeWidth={22} strokeLinecap="round" />
					))}
					<At x={400} y={440} scale={2.9}>
						<Bulb on={1} />
					</At>
					<circle cx={592} cy={598} r={94} fill={P.ink} />
					<text x={592} y={632} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={104} fill={P.yellow}>
						+1
					</text>
				</svg>
			</AbsoluteFill>
		</PaletteCtx.Provider>
	);
};

/** Channel banner: name and tagline in the safe area, two cartoon characters on the sides. */
export const BrandBanner: React.FC<BrandProps> = ({name, tagline, theme, left, right}) => {
	const P = palette(theme);
	const words = name.trim().split(/\s+/);
	const last = words.length > 1 ? words.pop() : '';
	const first = words.join(' ');
	return (
		<PaletteCtx.Provider value={P}>
			<AbsoluteFill>
				<Paper />
				<svg viewBox="0 0 2048 1152" width={2048} height={1152} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
					<Character x={250} y={1100} scale={1.3} preset={left} keys={[{at: 0, pose: 'point', face: 'happy'}]} seed={1} />
					<Character x={1810} y={1100} scale={1.3} facing={-1} preset={right} keys={[{at: 0, pose: 'point', face: 'wink'}]} seed={2} />
					<At x={338} y={420} scale={0.8} rot={-8}>
						<Bulb on={1} />
					</At>
					<At x={485} y={1070} scale={0.9}>
						<Coins count={5} />
					</At>
					<At x={1590} y={1070} scale={0.9}>
						<Books count={5} />
					</At>
					<At x={150} y={300} rot={10}>
						<StickyNote color={P.pink} size={120} />
					</At>
					<At x={1880} y={330} rot={-12}>
						<StickyNote color={P.teal} size={120} />
					</At>
					{[
						[560, 250, 1.1],
						[1480, 210, 0.9],
						[1940, 560, 1.1],
						[450, 840, 0.8],
						[1470, 900, 0.8],
					].map(([x, y, s], i) => (
						<At key={i} x={x} y={y} scale={s}>
							<Sparkle size={44} />
						</At>
					))}
				</svg>
				<div style={{position: 'absolute', left: 0, top: 430, width: 2048, display: 'flex', flexDirection: 'column', alignItems: 'center', fontFamily: FONT}}>
					<div style={{fontSize: 148, fontWeight: 800, lineHeight: 1.05, color: P.ink, whiteSpace: 'nowrap', textShadow: `0 8px 0 ${P.accent}55`}}>
						{first}
						{last ? <span style={{color: P.accent}}> {last}</span> : null}
					</div>
					<div style={{marginTop: 26, background: P.ink, color: P.paper, fontSize: 48, fontWeight: 700, padding: '8px 36px 12px', borderRadius: 40, whiteSpace: 'nowrap'}}>{tagline}</div>
				</div>
			</AbsoluteFill>
		</PaletteCtx.Provider>
	);
};
