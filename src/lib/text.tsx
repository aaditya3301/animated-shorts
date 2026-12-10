import React from 'react';
import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONT, W, usePalette} from './theme';
import {pop, ramp} from './motion';

const outline = (px: number, color: string) => ({
	WebkitTextStroke: `${px}px ${color}`,
	paintOrder: 'stroke fill' as const,
});

/** Headline whose words pop in one by one, starting at `at`, `gap` frames apart. */
export const Title: React.FC<{
	text: string;
	at: number;
	y: number;
	size?: number;
	color?: string;
	gap?: number;
	/** words (lowercase, no punctuation) to paint in the accent colour */
	accent?: string[];
	accentColor?: string;
	/** override when each word appears (frames, same order as words) */
	times?: number[];
}> = ({text, at, y, size = 110, color, gap = 4, accent = [], accentColor, times}) => {
	const C = usePalette();
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const words = text.split(' ');
	return (
		<div
			style={{
				position: 'absolute',
				top: y,
				left: 60,
				width: W - 120,
				textAlign: 'center',
				fontFamily: FONT,
				fontWeight: 800,
				fontSize: size,
				lineHeight: 1.05,
				color: color ?? C.text,
			}}
		>
			{words.map((w, i) => {
				const t0 = times?.[i] ?? at + i * gap;
				const s = pop(frame, t0, fps, 10);
				const key = w.toLowerCase().replace(/[^\p{L}\p{N}-]/gu, '');
				return (
					<span
						key={i}
						style={{
							display: 'inline-block',
							marginRight: size * 0.22,
							scale: String(s),
							opacity: frame < t0 ? 0 : 1,
							color: accent.some((a) => a.toLowerCase() === key) ? accentColor ?? C.accent : undefined,
						}}
					>
						{w}
					</span>
				);
			})}
		</div>
	);
};

/** A rubber stamp that slams in at `at`. */
export const Stamp: React.FC<{text: string; at: number; x: number; y: number; color?: string; size?: number; rot?: number}> = ({text, at, x, y, color, size = 90, rot = -10}) => {
	const C = usePalette();
	const frame = useCurrentFrame();
	if (frame < at) return null;
	const col = color ?? C.red;
	const t = ramp(frame, at, at + 6);
	return (
		<div
			style={{
				position: 'absolute',
				left: x,
				top: y,
				translate: '-50% -50%',
				rotate: `${rot}deg`,
				scale: String(interpolate(t, [0, 1], [2.4, 1])),
				opacity: t,
				fontFamily: FONT,
				fontWeight: 800,
				fontSize: size,
				color: col,
				border: `${size * 0.09}px solid ${col}`,
				borderRadius: size * 0.2,
				padding: `${size * 0.02}px ${size * 0.25}px`,
				letterSpacing: size * 0.04,
				background: C.id === 'night' ? 'rgba(20,18,31,0.85)' : 'rgba(255,255,255,0.85)',
			}}
		>
			{text}
		</div>
	);
};

/** Rounded label pill. */
export const Chip: React.FC<{
	text: string;
	at: number;
	x: number;
	y: number;
	bg?: string;
	color?: string;
	size?: number;
	rot?: number;
}> = ({text, at, x, y, bg, color, size = 54, rot = 0}) => {
	const C = usePalette();
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	if (frame < at) return null;
	return (
		<div
			style={{
				position: 'absolute',
				left: x,
				top: y,
				translate: '-50% -50%',
				rotate: `${rot}deg`,
				scale: String(pop(frame, at, fps)),
				fontFamily: FONT,
				fontWeight: 800,
				fontSize: size,
				color: color ?? C.chipText,
				background: bg ?? C.chipBg,
				border: `6px solid ${C.line}`,
				borderRadius: 999,
				padding: `${size * 0.12}px ${size * 0.55}px ${size * 0.04}px`,
				whiteSpace: 'nowrap',
				boxShadow: `0 8px 0 ${C.line}`,
			}}
		>
			{text}
		</div>
	);
};

/** Big rolling number. Animates from -> to between frames a and b. */
export const Counter: React.FC<{
	from: number;
	to: number;
	a: number;
	b: number;
	x: number;
	y: number;
	size?: number;
	color?: string | ((v: number) => string);
	label?: string;
	appearAt?: number;
}> = ({from, to, a, b, x, y, size = 220, color, label, appearAt = 0}) => {
	const C = usePalette();
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	if (frame < appearAt) return null;
	const v = Math.round(interpolate(frame, [a, Math.max(a + 1, b)], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
	const changing = frame >= a && frame <= b + 3;
	const s = pop(frame, appearAt, fps);
	return (
		<div
			style={{
				position: 'absolute',
				left: x,
				top: y,
				translate: '-50% -50%',
				scale: String(s * (changing ? 1 + Math.sin(frame * 1.7) * 0.03 : 1)),
				textAlign: 'center',
				fontFamily: FONT,
				fontWeight: 800,
			}}
		>
			<div style={{fontSize: size, lineHeight: 0.9, color: typeof color === 'function' ? color(v) : color ?? C.red, ...outline(14, C.id === 'night' ? '#0B0A12' : C.line)}}>{v}</div>
			{label ? <div style={{fontSize: size * 0.24, color: C.text, letterSpacing: 2, marginTop: 8}}>{label}</div> : null}
		</div>
	);
};

/** Text typed out character by character between frames a and b, with a cursor. */
export const Typewriter: React.FC<{text: string; a: number; b: number; style?: React.CSSProperties}> = ({text, a, b, style}) => {
	const frame = useCurrentFrame();
	const n = Math.round(interpolate(frame, [a, b], [0, text.length], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
	const cursor = Math.floor(frame / 8) % 2 === 0;
	return (
		<span style={style}>
			{text.slice(0, n)}
			<span style={{opacity: cursor ? 1 : 0}}>|</span>
		</span>
	);
};

/** A hand-drawn style strike-through line over an area, drawn from frame `at`. */
export const Strike: React.FC<{at: number; x: number; y: number; w: number; color?: string; thick?: number}> = ({at, x, y, w, color, thick = 18}) => {
	const C = usePalette();
	const frame = useCurrentFrame();
	const t = ramp(frame, at, at + 8);
	if (t <= 0) return null;
	return (
		<div
			style={{
				position: 'absolute',
				left: x - w / 2,
				top: y,
				width: w * t,
				height: thick,
				background: color ?? C.red,
				borderRadius: thick,
				rotate: '-6deg',
				transformOrigin: 'left center',
			}}
		/>
	);
};
