import React from 'react';
import {random, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, FONT, H, W} from './theme';
import {pop} from './motion';

/**
 * Flat SVG props. Each is drawn centred on (0,0); place with <At x y scale rot>.
 * Use inside <Stage> (an SVG canvas the size of the video).
 */

export const Stage: React.FC<{children: React.ReactNode; style?: React.CSSProperties}> = ({children, style}) => (
	<svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} style={{position: 'absolute', inset: 0, overflow: 'visible', ...style}}>
		{children}
	</svg>
);

export const At: React.FC<{
	x: number;
	y: number;
	scale?: number;
	rot?: number;
	opacity?: number;
	children: React.ReactNode;
}> = ({x, y, scale = 1, rot = 0, opacity = 1, children}) => (
	<g transform={`translate(${x} ${y}) rotate(${rot}) scale(${scale})`} opacity={opacity}>
		{children}
	</g>
);

/** Pops a child in at frame `at` (scale 0 -> 1 with overshoot). */
export const PopIn: React.FC<{at: number; x: number; y: number; scale?: number; rot?: number; children: React.ReactNode}> = ({
	at,
	x,
	y,
	scale = 1,
	rot = 0,
	children,
}) => {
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

export const StickyNote: React.FC<{color?: string; size?: number}> = ({color = C.yellow, size = 120}) => {
	const h = size / 2;
	return (
		<g>
			<path d={`M ${-h} ${-h} H ${h} V ${h * 0.55} L ${h * 0.55} ${h} H ${-h} Z`} fill={color} stroke={C.ink} strokeWidth={sw} strokeLinejoin="round" />
			<path d={`M ${h} ${h * 0.55} L ${h * 0.55} ${h * 0.55} L ${h * 0.55} ${h}`} fill="none" stroke={C.ink} strokeWidth={sw - 2} strokeLinejoin="round" />
			{[-0.45, -0.1, 0.25].map((k, i) => (
				<path key={i} d={`M ${-h * 0.65} ${k * size} H ${h * (i === 2 ? 0.1 : 0.6)}`} stroke={C.ink} strokeWidth={6} strokeLinecap="round" opacity={0.55} />
			))}
		</g>
	);
};

export const Phone: React.FC<{scroll?: number; size?: number}> = ({scroll = 0, size = 1}) => {
	const rows = [0, 1, 2, 3, 4, 5, 6];
	const off = (scroll * 60) % 60;
	return (
		<g transform={`scale(${size})`}>
			<rect x={-42} y={-80} width={84} height={160} rx={16} fill={C.ink} />
			<clipPath id="phoneScreen">
				<rect x={-34} y={-68} width={68} height={136} rx={8} />
			</clipPath>
			<rect x={-34} y={-68} width={68} height={136} rx={8} fill={C.blue} />
			<g clipPath="url(#phoneScreen)">
				{rows.map((r) => (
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
	const minAng = (hours % 1) * 360;
	const hrAng = (hours / 12) * 360;
	return (
		<g transform={`scale(${size})`}>
			<circle r={90} fill={C.white} stroke={C.ink} strokeWidth={sw + 2} />
			{Array.from({length: 12}).map((_, i) => {
				const a = (i / 12) * Math.PI * 2;
				return <circle key={i} cx={Math.sin(a) * 72} cy={-Math.cos(a) * 72} r={i % 3 === 0 ? 6 : 3.5} fill={C.ink} />;
			})}
			<path d="M 0 0 L 0 -42" stroke={C.ink} strokeWidth={10} strokeLinecap="round" transform={`rotate(${hrAng})`} />
			<path d="M 0 0 L 0 -64" stroke={C.red} strokeWidth={7} strokeLinecap="round" transform={`rotate(${minAng})`} />
			<circle r={8} fill={C.ink} />
		</g>
	);
};

export const Laptop: React.FC<{open: number; children?: React.ReactNode}> = ({open, children}) => (
	<g>
		{/* lid: scaled vertically from the hinge to fake opening */}
		<g transform={`translate(0 0) scale(1 ${Math.max(0.02, open)})`}>
			<rect x={-190} y={-250} width={380} height={250} rx={18} fill={C.ink} />
			<rect x={-172} y={-234} width={344} height={218} rx={8} fill="#2C2A45" />
			{open > 0.9 ? children : null}
		</g>
		{/* base */}
		<path d="M -230 0 H 230 L 205 34 H -205 Z" fill={C.inkSoft} stroke={C.ink} strokeWidth={sw} strokeLinejoin="round" />
		<rect x={-40} y={4} width={80} height={10} rx={5} fill={C.ink} opacity={0.5} />
	</g>
);

export const Cup: React.FC = () => (
	<g>
		<path d="M -40 -45 H 40 L 32 45 H -32 Z" fill={C.teal} stroke={C.ink} strokeWidth={sw} strokeLinejoin="round" />
		<path d="M 38 -25 C 75 -25, 75 25, 34 22" fill="none" stroke={C.ink} strokeWidth={sw} />
		<path d="M -15 -70 C -5 -85, -25 -95, -12 -110 M 10 -70 C 20 -85, 0 -95, 13 -110" stroke={C.inkSoft} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.5} />
	</g>
);

export const Basket: React.FC = () => (
	<g>
		<path d="M -60 -20 H 60 L 48 55 H -48 Z" fill="#C98A4B" stroke={C.ink} strokeWidth={sw} strokeLinejoin="round" />
		{[-30, 0, 30].map((x) => (
			<path key={x} d={`M ${x} -20 L ${x * 0.8} 55`} stroke={C.ink} strokeWidth={4} opacity={0.5} />
		))}
		<path d="M -40 -20 C -30 -55, 25 -60, 35 -20" fill={C.pink} stroke={C.ink} strokeWidth={sw - 1} />
	</g>
);

export const MessageIcon: React.FC = () => (
	<g>
		<path d="M -60 -45 H 60 Q 70 -45 70 -35 V 25 Q 70 35 60 35 H -10 L -40 60 L -32 35 H -60 Q -70 35 -70 25 V -35 Q -70 -45 -60 -45 Z" fill={C.blue} stroke={C.ink} strokeWidth={sw} strokeLinejoin="round" />
		{[-25, 0, 25].map((x) => (
			<circle key={x} cx={x} cy={-5} r={8} fill={C.white} />
		))}
	</g>
);

export const Weight: React.FC<{label?: string; size?: number; color?: string}> = ({label = 'TASK', size = 1, color = C.ink}) => (
	<g transform={`scale(${size})`}>
		<path d="M -40 -110 C -40 -150, 40 -150, 40 -110" fill="none" stroke={C.ink} strokeWidth={18} />
		<path d="M -110 -105 H 110 L 135 95 H -135 Z" fill={color} stroke={C.ink} strokeWidth={sw} strokeLinejoin="round" />
		<text y={22} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={66} fill={C.white}>
			{label}
		</text>
	</g>
);

export const ThoughtBubble: React.FC<{w?: number; h?: number; children?: React.ReactNode}> = ({w = 300, h = 190, children}) => (
	<g>
		<circle cx={-w * 0.42} cy={h * 0.62} r={12} fill={C.white} stroke={C.ink} strokeWidth={5} />
		<circle cx={-w * 0.3} cy={h * 0.48} r={20} fill={C.white} stroke={C.ink} strokeWidth={5} />
		<ellipse rx={w / 2} ry={h / 2} fill={C.white} stroke={C.ink} strokeWidth={sw} />
		{children}
	</g>
);

export const TimerRing: React.FC<{progress: number; label: string; r?: number; color?: string}> = ({progress, label, r = 150, color = C.orange}) => {
	const circ = 2 * Math.PI * r;
	return (
		<g>
			<circle r={r} fill={C.white} stroke={C.ink} strokeWidth={sw + 2} />
			<circle r={r - 22} fill="none" stroke={C.paper2} strokeWidth={26} />
			<circle
				r={r - 22}
				fill="none"
				stroke={color}
				strokeWidth={26}
				strokeLinecap="round"
				strokeDasharray={`${circ} ${circ}`}
				strokeDashoffset={circ * (1 - progress)}
				transform="rotate(-90)"
				pathLength={circ}
			/>
			<rect x={-22} y={-r - 34} width={44} height={22} rx={6} fill={C.ink} />
			<text y={r * 0.17} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={r * 0.55} fill={C.ink}>
				{label}
			</text>
		</g>
	);
};

export const Checkbox: React.FC<{checked: number; size?: number}> = ({checked, size = 64}) => {
	const h = size / 2;
	const len = 100;
	return (
		<g>
			<rect x={-h} y={-h} width={size} height={size} rx={12} fill={checked > 0 ? C.green : C.white} stroke={C.ink} strokeWidth={sw} />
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

export const Ball: React.FC<{r?: number; spin?: number}> = ({r = 70, spin = 0}) => (
	<g transform={`rotate(${spin})`}>
		<circle r={r} fill={C.yellow} stroke={C.ink} strokeWidth={sw} />
		<path d={`M ${-r} 0 Q 0 ${r * 0.5} ${r} 0`} fill="none" stroke={C.ink} strokeWidth={5} opacity={0.6} />
		<path d={`M 0 ${-r} Q ${r * 0.5} 0 0 ${r}`} fill="none" stroke={C.ink} strokeWidth={5} opacity={0.6} />
	</g>
);

export const Sparkle: React.FC<{size?: number; color?: string}> = ({size = 30, color = C.yellow}) => (
	<path
		d={`M 0 ${-size} Q ${size * 0.15} ${-size * 0.15} ${size} 0 Q ${size * 0.15} ${size * 0.15} 0 ${size} Q ${-size * 0.15} ${size * 0.15} ${-size} 0 Q ${-size * 0.15} ${-size * 0.15} 0 ${-size} Z`}
		fill={color}
		stroke={C.ink}
		strokeWidth={4}
		strokeLinejoin="round"
	/>
);

/** Confetti burst from (x, y) starting at frame `at`. */
export const Confetti: React.FC<{at: number; x: number; y: number; count?: number}> = ({at, x, y, count = 60}) => {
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
