import React from 'react';
import {random, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONT, H, W, usePalette} from './theme';
import {pop} from './motion';

/**
 * Flat SVG props. Each is drawn centred on (0,0); place with <At x y scale rot>.
 * Use inside <Stage> (an SVG canvas the size of the video). Colours come from the
 * active theme palette: outlines use `line`, dark objects `dark`, light surfaces `card`.
 */

export const Stage: React.FC<{children: React.ReactNode; style?: React.CSSProperties}> = ({children, style}) => (
	<svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible', ...style}}>
		{children}
	</svg>
);

export const At: React.FC<{x: number; y: number; scale?: number; rot?: number; opacity?: number; children: React.ReactNode}> = ({x, y, scale = 1, rot = 0, opacity = 1, children}) => (
	<g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity}>
		{children}
	</g>
);

/** Pops a child in at frame `at` (scale 0 -> 1 with overshoot). */
export const PopIn: React.FC<{at: number; x: number; y: number; scale?: number; rot?: number; children: React.ReactNode}> = ({at, x, y, scale = 1, rot = 0, children}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const s = pop(frame, at, fps);
	if (frame < at) return null;
	return (
		<At x={x} y={y} scale={scale * s} rot={rot * s}>
			{children}
		</At>
	);
};

const sw = 7; // standard outline width

export const StickyNote: React.FC<{color?: string; size?: number}> = ({color, size = 120}) => {
	const C = usePalette();
	const h = size / 2;
	return (
		<g>
			<path d={`M ${-h} ${-h} H ${h} V ${h * 0.55} L ${h * 0.55} ${h} H ${-h} Z`} fill={color ?? C.yellow} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			<path d={`M ${h} ${h * 0.55} L ${h * 0.55} ${h * 0.55} L ${h * 0.55} ${h}`} fill="none" stroke={C.line} strokeWidth={sw - 2} strokeLinejoin="round" />
			{[-0.45, -0.1, 0.25].map((k, i) => (
				<path key={i} d={`M ${-h * 0.65} ${k * size} H ${h * (i === 2 ? 0.1 : 0.6)}`} stroke={C.faceInk} strokeWidth={6} strokeLinecap="round" opacity={0.45} />
			))}
		</g>
	);
};

let phoneId = 0;
export const Phone: React.FC<{scroll?: number; size?: number; screen?: React.ReactNode}> = ({scroll = 0, size = 1, screen}) => {
	const C = usePalette();
	const [id] = React.useState(() => `phoneScreen${phoneId++}`);
	const rows = [0, 1, 2, 3, 4, 5, 6];
	const off = (scroll * 60) % 60;
	return (
		<g transform={`scale(${size})`}>
			<rect x={-42} y={-80} width={84} height={160} rx={16} fill={C.dark} stroke={C.line} strokeWidth={4} />
			<clipPath id={id}>
				<rect x={-34} y={-68} width={68} height={136} rx={8} />
			</clipPath>
			<rect x={-34} y={-68} width={68} height={136} rx={8} fill={C.blue} />
			<g clipPath={`url(#${id})`}>
				{screen ??
					rows.map((r) => (
						<g key={r} transform={`translate(0 ${-80 + r * 60 - off})`}>
							<rect x={-28} y={6} width={56} height={34} rx={6} fill={[C.pink, C.yellow, C.teal][(r + Math.floor(scroll)) % 3]} />
							<rect x={-28} y={44} width={36} height={6} rx={3} fill={C.white} opacity={0.8} />
						</g>
					))}
			</g>
		</g>
	);
};

export const Clock: React.FC<{hours: number; size?: number}> = ({hours, size = 1}) => {
	const C = usePalette();
	const minAng = (hours % 1) * 360;
	const hrAng = (hours / 12) * 360;
	return (
		<g transform={`scale(${size})`}>
			<circle r={90} fill={C.card} stroke={C.line} strokeWidth={sw + 2} />
			{Array.from({length: 12}).map((_, i) => {
				const a = (i / 12) * Math.PI * 2;
				return <circle key={i} cx={Math.sin(a) * 72} cy={-Math.cos(a) * 72} r={i % 3 === 0 ? 6 : 3.5} fill={C.cardText} />;
			})}
			<path d="M 0 0 L 0 -42" stroke={C.cardText} strokeWidth={10} strokeLinecap="round" transform={`rotate(${hrAng})`} />
			<path d="M 0 0 L 0 -64" stroke={C.red} strokeWidth={7} strokeLinecap="round" transform={`rotate(${minAng})`} />
			<circle r={8} fill={C.cardText} />
		</g>
	);
};

/** Screen content area: x −172..172, y −234..−16 (draw SVG there). */
export const Laptop: React.FC<{open: number; children?: React.ReactNode}> = ({open, children}) => {
	const C = usePalette();
	return (
		<g>
			<g transform={`scale(1 ${Math.max(0.02, open)})`}>
				<rect x={-190} y={-250} width={380} height={250} rx={18} fill={C.dark} stroke={C.line} strokeWidth={4} />
				<rect x={-172} y={-234} width={344} height={218} rx={8} fill="#2C2A45" />
				{open > 0.9 ? children : null}
			</g>
			<path d="M -230 0 H 230 L 205 34 H -205 Z" fill={C.inkSoft} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			<rect x={-40} y={4} width={80} height={10} rx={5} fill={C.dark} opacity={0.5} />
		</g>
	);
};

export const Cup: React.FC<{color?: string}> = ({color}) => {
	const C = usePalette();
	return (
		<g>
			<path d="M -40 -45 H 40 L 32 45 H -32 Z" fill={color ?? C.teal} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			<path d="M 38 -25 C 75 -25, 75 25, 34 22" fill="none" stroke={C.line} strokeWidth={sw} />
			<path d="M -15 -70 C -5 -85, -25 -95, -12 -110 M 10 -70 C 20 -85, 0 -95, 13 -110" stroke={C.inkSoft} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.5} />
		</g>
	);
};

export const Basket: React.FC = () => {
	const C = usePalette();
	return (
		<g>
			<path d="M -60 -20 H 60 L 48 55 H -48 Z" fill="#C98A4B" stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			{[-30, 0, 30].map((x) => (
				<path key={x} d={`M ${x} -20 L ${x * 0.8} 55`} stroke={C.faceInk} strokeWidth={4} opacity={0.4} />
			))}
			<path d="M -40 -20 C -30 -55, 25 -60, 35 -20" fill={C.pink} stroke={C.line} strokeWidth={sw - 1} />
		</g>
	);
};

export const MessageIcon: React.FC<{color?: string}> = ({color}) => {
	const C = usePalette();
	return (
		<g>
			<path d="M -60 -45 H 60 Q 70 -45 70 -35 V 25 Q 70 35 60 35 H -10 L -40 60 L -32 35 H -60 Q -70 35 -70 25 V -35 Q -70 -45 -60 -45 Z" fill={color ?? C.blue} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			{[-25, 0, 25].map((x) => (
				<circle key={x} cx={x} cy={-5} r={8} fill={C.white} />
			))}
		</g>
	);
};

export const Weight: React.FC<{label?: string; size?: number; color?: string}> = ({label = 'TASK', size = 1, color}) => {
	const C = usePalette();
	return (
		<g transform={`scale(${size})`}>
			<path d="M -40 -110 C -40 -150, 40 -150, 40 -110" fill="none" stroke={C.line} strokeWidth={18} />
			<path d="M -110 -105 H 110 L 135 95 H -135 Z" fill={color ?? C.dark} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			<text y={22} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={66} fill={C.white}>
				{label}
			</text>
		</g>
	);
};

export const ThoughtBubble: React.FC<{w?: number; h?: number; children?: React.ReactNode}> = ({w = 300, h = 190, children}) => {
	const C = usePalette();
	return (
		<g>
			<circle cx={-w * 0.42} cy={h * 0.62} r={12} fill={C.card} stroke={C.line} strokeWidth={5} />
			<circle cx={-w * 0.3} cy={h * 0.48} r={20} fill={C.card} stroke={C.line} strokeWidth={5} />
			<ellipse rx={w / 2} ry={h / 2} fill={C.card} stroke={C.line} strokeWidth={sw} />
			{children}
		</g>
	);
};

export const TimerRing: React.FC<{progress: number; label: string; r?: number; color?: string}> = ({progress, label, r = 150, color}) => {
	const C = usePalette();
	const circ = 2 * Math.PI * r;
	return (
		<g>
			<circle r={r} fill={C.card} stroke={C.line} strokeWidth={sw + 2} />
			<circle r={r - 22} fill="none" stroke={C.paper2} strokeWidth={26} />
			<circle r={r - 22} fill="none" stroke={color ?? C.accent} strokeWidth={26} strokeLinecap="round" strokeDasharray={`${circ} ${circ}`} strokeDashoffset={circ * (1 - progress)} transform="rotate(-90)" pathLength={circ} />
			<rect x={-22} y={-r - 34} width={44} height={22} rx={6} fill={C.line} />
			<text y={r * 0.17} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={r * 0.55} fill={C.cardText}>
				{label}
			</text>
		</g>
	);
};

export const Checkbox: React.FC<{checked: number; size?: number}> = ({checked, size = 64}) => {
	const C = usePalette();
	const h = size / 2;
	const len = 100;
	return (
		<g>
			<rect x={-h} y={-h} width={size} height={size} rx={12} fill={checked > 0 ? C.green : C.card} stroke={C.line} strokeWidth={sw} />
			<path
				d={`M ${-h * 0.55} 0 L ${-h * 0.1} ${h * 0.45} L ${h * 0.6} ${-h * 0.5}`}
				fill="none"
				stroke={C.white}
				strokeWidth={9}
				strokeLinecap="round"
				strokeLinejoin="round"
				pathLength={len}
				strokeDasharray={len}
				strokeDashoffset={len * (1 - checked)}
			/>
		</g>
	);
};

export const Ball: React.FC<{r?: number; spin?: number; color?: string}> = ({r = 70, spin = 0, color}) => {
	const C = usePalette();
	return (
		<g transform={`rotate(${spin})`}>
			<circle r={r} fill={color ?? C.yellow} stroke={C.line} strokeWidth={sw} />
			<path d={`M ${-r} 0 Q 0 ${r * 0.5} ${r} 0`} fill="none" stroke={C.faceInk} strokeWidth={5} opacity={0.5} />
			<path d={`M 0 ${-r} Q ${r * 0.5} 0 0 ${r}`} fill="none" stroke={C.faceInk} strokeWidth={5} opacity={0.5} />
		</g>
	);
};

export const Sparkle: React.FC<{size?: number; color?: string}> = ({size = 30, color}) => {
	const C = usePalette();
	return (
		<path
			d={`M 0 ${-size} Q ${size * 0.15} ${-size * 0.15} ${size} 0 Q ${size * 0.15} ${size * 0.15} 0 ${size} Q ${-size * 0.15} ${size * 0.15} ${-size} 0 Q ${-size * 0.15} ${-size * 0.15} 0 ${-size} Z`}
			fill={color ?? C.yellow}
			stroke={C.line}
			strokeWidth={4}
			strokeLinejoin="round"
		/>
	);
};

/** Confetti burst from (x, y) starting at frame `at`. */
export const Confetti: React.FC<{at: number; x: number; y: number; count?: number}> = ({at, x, y, count = 60}) => {
	const C = usePalette();
	const frame = useCurrentFrame();
	const t = frame - at;
	if (t < 0) return null;
	const colors = [C.orange, C.yellow, C.teal, C.pink, C.blue, C.green];
	return (
		<g>
			{Array.from({length: count}).map((_, i) => {
				const a = random(`a${i}`) * Math.PI * 2;
				const v = 14 + random(`v${i}`) * 22;
				const px = x + Math.cos(a) * v * t * 0.9;
				const py = y + Math.sin(a) * v * t * 0.9 - 10 * t + 0.9 * t * t;
				const rot = random(`r${i}`) * 360 + t * 12;
				const op = Math.max(0, 1 - t / 55);
				return <rect key={i} x={px} y={py} width={16} height={26} fill={colors[i % colors.length]} transform={`rotate(${rot} ${px} ${py})`} opacity={op} />;
			})}
		</g>
	);
};

/** A simple desk/table with a drawer (seen from the front). Top surface at y = 0. */
export const Desk: React.FC<{w?: number; color?: string}> = ({w = 420, color}) => {
	const C = usePalette();
	const h = w / 2;
	return (
		<g>
			<rect x={-h} y={-14} width={w} height={28} rx={8} fill={color ?? '#C98A4B'} stroke={C.line} strokeWidth={sw} />
			<rect x={-h + 20} y={14} width={16} height={190} fill={color ?? '#C98A4B'} stroke={C.line} strokeWidth={sw - 1} />
			<rect x={h - 36} y={14} width={16} height={190} fill={color ?? '#C98A4B'} stroke={C.line} strokeWidth={sw - 1} />
			<rect x={h * 0.15} y={14} width={h * 0.7} height={60} rx={6} fill={color ?? '#C98A4B'} stroke={C.line} strokeWidth={sw - 1} />
			<rect x={h * 0.42} y={38} width={h * 0.16} height={10} rx={5} fill={C.line} />
		</g>
	);
};

/** Stack of books; `count` can be fractional while growing. */
export const Books: React.FC<{count?: number}> = ({count = 6}) => {
	const C = usePalette();
	const colors = [C.blue, C.red, C.green, C.yellow, C.purple, C.teal, C.orange, C.pink];
	return (
		<g>
			{Array.from({length: Math.ceil(count)}).map((_, i) => {
				const w = 150 - ((i * 37) % 40);
				const s = Math.min(1, count - i);
				return (
					<g key={i} transform={`translate(${((i * 13) % 20) - 10} ${-i * 34}) scale(${s})`}>
						<rect x={-w / 2} y={-30} width={w} height={30} rx={5} fill={colors[i % colors.length]} stroke={C.line} strokeWidth={5} />
						<rect x={-w / 2 + 10} y={-22} width={w * 0.4} height={6} rx={3} fill={C.white} opacity={0.75} />
					</g>
				);
			})}
		</g>
	);
};

/** A window with a sky (day/night). */
export const Window: React.FC<{night?: boolean; w?: number; h?: number}> = ({night = false, w = 300, h = 360}) => {
	const C = usePalette();
	return (
		<g>
			<rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} fill={night ? '#1B2140' : '#9ED3FF'} stroke={C.line} strokeWidth={sw + 2} />
			{night ? (
				<g>
					<circle cx={w * 0.2} cy={-h * 0.22} r={34} fill="#FFE9A8" />
					<circle cx={w * 0.2 + 14} cy={-h * 0.22 - 8} r={30} fill="#1B2140" />
					{[...Array(7)].map((_, i) => (
						<circle key={i} cx={-w * 0.35 + ((i * 53) % (w * 0.7))} cy={-h * 0.35 + ((i * 89) % (h * 0.6))} r={3} fill="#FFFFFF" opacity={0.8} />
					))}
				</g>
			) : (
				<g>
					<circle cx={w * 0.22} cy={-h * 0.24} r={36} fill="#FFD23F" />
					<ellipse cx={-w * 0.15} cy={h * 0.05} rx={60} ry={24} fill="#FFFFFF" />
				</g>
			)}
			<path d={`M 0 ${-h / 2} V ${h / 2} M ${-w / 2} 0 H ${w / 2}`} stroke={C.line} strokeWidth={sw} />
		</g>
	);
};

/** A simple door, optionally open (0..1). */
export const Door: React.FC<{open?: number; color?: string}> = ({open = 0, color}) => {
	const C = usePalette();
	return (
		<g>
			<rect x={-90} y={-360} width={180} height={360} fill={C.dark} stroke={C.line} strokeWidth={sw} />
			<g transform={`translate(-90 0) scale(${1 - open * 0.8} 1) translate(90 0)`}>
				<rect x={-90} y={-360} width={180} height={360} rx={4} fill={color ?? '#C98A4B'} stroke={C.line} strokeWidth={sw} />
				<circle cx={60} cy={-170} r={10} fill={C.yellow} stroke={C.line} strokeWidth={4} />
			</g>
		</g>
	);
};

/** A speech bubble with text (SVG). Tail points down-left by default. */
export const SpeechBubble: React.FC<{text: string; w?: number; size?: number; tail?: 'left' | 'right'}> = ({text, w = 360, size = 46, tail = 'left'}) => {
	const C = usePalette();
	const h = size * 2.2;
	const tx = tail === 'left' ? -w * 0.25 : w * 0.25;
	return (
		<g>
			<path d={`M ${tx - 20} ${h / 2 - 4} L ${tx - (tail === 'left' ? 40 : -40)} ${h / 2 + 46} L ${tx + 20} ${h / 2 - 4} Z`} fill={C.card} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			<rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={C.card} stroke={C.line} strokeWidth={sw} />
			<rect x={tx - 18} y={h / 2 - 10} width={36} height={14} fill={C.card} />
			<text y={size * 0.35} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={size} fill={C.cardText}>
				{text}
			</text>
		</g>
	);
};

/** Coins / money stack (for money stories). */
export const Coins: React.FC<{count?: number}> = ({count = 5}) => {
	const C = usePalette();
	return (
		<g>
			{Array.from({length: Math.ceil(count)}).map((_, i) => (
				<g key={i} transform={`translate(0 ${-i * 16}) scale(${Math.min(1, count - i)})`}>
					<ellipse rx={60} ry={20} cy={8} fill="#D9A400" stroke={C.line} strokeWidth={5} />
					<ellipse rx={60} ry={20} fill="#FFD23F" stroke={C.line} strokeWidth={5} />
					<text y={9} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={24} fill="#8A6A00">
						₹
					</text>
				</g>
			))}
		</g>
	);
};

/** Lightbulb (idea moment); `on` 0..1 glow. */
export const Bulb: React.FC<{on?: number}> = ({on = 1}) => {
	const C = usePalette();
	return (
		<g>
			{on > 0 ? <circle r={120} fill={C.yellow} opacity={0.25 * on} /> : null}
			<path d="M -45 10 C -75 -30, -50 -95, 0 -95 C 50 -95, 75 -30, 45 10 L 30 40 H -30 Z" fill={on > 0.5 ? C.yellow : C.card} stroke={C.line} strokeWidth={sw} strokeLinejoin="round" />
			<rect x={-30} y={40} width={60} height={34} rx={8} fill={C.inkSoft} stroke={C.line} strokeWidth={sw - 1} />
			<path d="M -16 0 L -8 -26 L 0 -6 L 8 -26 L 16 0" fill="none" stroke={C.faceInk} strokeWidth={5} opacity={0.6} />
		</g>
	);
};
