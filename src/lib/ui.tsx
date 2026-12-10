import React from 'react';
import {interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONT, usePalette} from './theme';
import {EASE_OUT, pop, ramp} from './motion';

/**
 * Motion-graphics kit: product-UI style cards, charts and widgets (HTML, absolutely positioned).
 * Every component takes `at` (frame it appears) and x/y (top-left, canvas px) or a box.
 */

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

type Box = {x: number; y: number; w: number; h?: number};

/** Rounded card that pops in. Base for the others. */
export const Card: React.FC<Box & {at: number; children?: React.ReactNode; glow?: string; pad?: number; style?: React.CSSProperties}> = ({x, y, w, h, at, children, glow, pad = 28, style}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const C = usePalette();
	if (frame < at) return null;
	const s = pop(frame, at, fps, 14);
	return (
		<div
			style={{
				position: 'absolute',
				left: x,
				top: y,
				width: w,
				height: h,
				padding: pad,
				boxSizing: 'border-box',
				borderRadius: 30,
				background: C.card,
				color: C.cardText,
				border: `5px solid ${C.id === 'night' ? 'rgba(255,255,255,0.12)' : C.line}`,
				boxShadow: glow ? `0 0 60px ${glow}, 0 10px 0 rgba(0,0,0,0.18)` : C.id === 'night' ? '0 20px 60px rgba(0,0,0,0.5)' : `0 10px 0 ${C.line}`,
				scale: String(0.9 + 0.1 * s),
				opacity: Math.min(1, s * 1.4),
				fontFamily: FONT,
				...style,
			}}
		>
			{children}
		</div>
	);
};

/** Retention-style line chart. `points` are 0..1 values; draws in from a to b. Optional shaded window. */
export const LineChart: React.FC<
	Box & {at: number; points: number[]; a?: number; b?: number; color?: string; label?: string; badge?: {text: string; color?: string}; window?: [number, number]; yLabels?: boolean}
> = ({x, y, w, h = 360, at, points, a, b, color, label, badge, window: win, yLabels = true}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	const col = color ?? C.accent;
	const t = ramp(frame, a ?? at + 6, b ?? at + 36);
	const cw = w - 56 - (yLabels ? 50 : 0);
	const ch = h - 120;
	const n = points.length;
	const upto = Math.max(2, Math.round(t * (n - 1)) + 1);
	const px = (i: number) => (i / (n - 1)) * cw;
	const py = (v: number) => (1 - v) * ch;
	const path = points
		.slice(0, upto)
		.map((v, i) => `${i ? 'L' : 'M'}${px(i).toFixed(1)} ${py(v).toFixed(1)}`)
		.join(' ');
	const last = points[upto - 1];
	return (
		<Card x={x} y={y} w={w} h={h} at={at}>
			<div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 34, fontWeight: 800}}>
				<span>{label}</span>
				{badge && frame > (b ?? at + 36) ? (
					<span style={{fontSize: 22, padding: '4px 14px', borderRadius: 10, background: badge.color ?? C.red, color: '#fff', letterSpacing: 1}}>{badge.text}</span>
				) : null}
			</div>
			<svg width={cw + (yLabels ? 50 : 0)} height={ch + 10} style={{marginTop: 18, overflow: 'visible'}}>
				<g transform={`translate(${yLabels ? 50 : 0} 4)`}>
					{[0, 0.5, 1].map((v) => (
						<g key={v}>
							<line x1={0} x2={cw} y1={py(v)} y2={py(v)} stroke={C.cardText} strokeOpacity={0.12} strokeWidth={2} />
							{yLabels ? (
								<text x={-12} y={py(v) + 8} textAnchor="end" fontSize={20} fill={C.cardText} opacity={0.5} fontFamily={FONT}>
									{v * 100}%
								</text>
							) : null}
						</g>
					))}
					{win ? <rect x={px(win[0] * (n - 1))} y={0} width={px((win[1] - win[0]) * (n - 1))} height={ch} fill={C.red} opacity={0.14 * t} /> : null}
					<path d={`${path} L ${px(upto - 1)} ${ch} L 0 ${ch} Z`} fill={col} opacity={0.18} />
					<path d={path} fill="none" stroke={col} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
					<circle cx={px(upto - 1)} cy={py(last)} r={11} fill={col} stroke={C.card} strokeWidth={4} />
				</g>
			</svg>
		</Card>
	);
};

/** Bar chart with a median line; highlighted bars use the accent colour. */
export const BarChart: React.FC<Box & {at: number; values: number[]; highlight?: number[]; median?: boolean; label?: string; topLabel?: string}> = ({x, y, w, h = 420, at, values, highlight = [], median = true, label, topLabel}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const C = usePalette();
	const max = Math.max(...values);
	const sorted = [...values].sort((p, q) => p - q);
	const med = sorted[Math.floor(sorted.length / 2)];
	const cw = w - 56;
	const ch = h - 130;
	const bw = cw / values.length;
	return (
		<Card x={x} y={y} w={w} h={h} at={at}>
			<div style={{fontSize: 32, fontWeight: 800, display: 'flex', justifyContent: 'space-between'}}>
				<span>{label}</span>
				<span style={{color: C.accent}}>{topLabel}</span>
			</div>
			<svg width={cw} height={ch} style={{marginTop: 20, overflow: 'visible'}}>
				{values.map((v, i) => {
					const g = pop(frame, at + 6 + i * 2, fps, 16);
					const bh = (v / max) * ch * Math.min(1, g);
					const hi = highlight.includes(i);
					return <rect key={i} x={i * bw + bw * 0.15} y={ch - bh} width={bw * 0.7} height={bh} rx={6} fill={hi ? C.accent : C.cardText} opacity={hi ? 1 : 0.28} />;
				})}
				{median ? (
					<g opacity={ramp(frame, at + 20, at + 30)}>
						<line x1={0} x2={cw} y1={ch - (med / max) * ch} y2={ch - (med / max) * ch} stroke={C.cardText} strokeDasharray="10 8" strokeWidth={3} opacity={0.7} />
						<text x={cw} y={ch - (med / max) * ch - 10} textAnchor="end" fontSize={20} fill={C.cardText} fontFamily={FONT} opacity={0.7}>
							MEDIAN
						</text>
					</g>
				) : null}
			</svg>
		</Card>
	);
};

/** Big number card with a label and an optional delta line; the number counts up between a and b. */
export const StatCard: React.FC<Box & {at: number; label: string; value: number; a?: number; b?: number; suffix?: string; delta?: string; deltaColor?: string; format?: (n: number) => string}> = ({
	x,
	y,
	w,
	h,
	at,
	label,
	value,
	a,
	b,
	suffix = '',
	delta,
	deltaColor,
	format,
}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	const v = interpolate(frame, [a ?? at + 4, b ?? at + 30], [0, value], {...clamp, easing: EASE_OUT});
	const f = format ?? ((n: number) => Math.round(n).toLocaleString('en-US'));
	return (
		<Card x={x} y={y} w={w} h={h} at={at}>
			<div style={{fontSize: 26, letterSpacing: 2, opacity: 0.6, fontWeight: 700}}>{label.toUpperCase()}</div>
			<div style={{fontSize: 96, fontWeight: 800, lineHeight: 1.05}}>
				{f(v)}
				{suffix}
			</div>
			{delta ? <div style={{fontSize: 28, fontWeight: 700, color: deltaColor ?? C.green}}>{delta}</div> : null}
		</Card>
	);
};

/** A phone frame with HTML content inside (e.g. an app screen). x/y is the phone's top-left. */
export const PhoneFrame: React.FC<{x: number; y: number; scale?: number; at: number; children?: React.ReactNode; tilt?: number}> = ({x, y, scale = 1, at, children, tilt = 0}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const C = usePalette();
	if (frame < at) return null;
	const s = pop(frame, at, fps, 13);
	return (
		<div style={{position: 'absolute', left: x, top: y, width: 420, height: 860, transformOrigin: 'top left', scale: String(scale * (0.85 + 0.15 * s)), rotate: `${tilt}deg`, opacity: Math.min(1, s * 1.5)}}>
			<div style={{position: 'absolute', inset: 0, borderRadius: 64, background: '#121018', border: `6px solid ${C.line}`, boxShadow: '0 30px 60px rgba(0,0,0,0.35)'}} />
			<div style={{position: 'absolute', inset: 18, borderRadius: 48, overflow: 'hidden', background: C.card, color: C.cardText, fontFamily: FONT}}>{children}</div>
			<div style={{position: 'absolute', top: 26, left: 160, width: 100, height: 26, borderRadius: 20, background: '#121018'}} />
		</div>
	);
};

/** Assistant-style message card whose lines appear (with checkmarks) at given frames. */
export const ChatCard: React.FC<Box & {at: number; title?: string; lines: {text: string; at: number}[]; icon?: string}> = ({x, y, w, at, title = 'Claude', lines, icon = '✳'}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	return (
		<Card x={x} y={y} w={w} at={at}>
			<div style={{display: 'flex', alignItems: 'center', gap: 12, fontSize: 32, fontWeight: 800}}>
				<span style={{color: C.orange, fontSize: 36}}>{icon}</span>
				{title}
			</div>
			{lines.map((l, i) =>
				frame >= l.at ? (
					<div key={i} style={{display: 'flex', gap: 14, marginTop: 14, fontSize: 30, fontWeight: 600, opacity: ramp(frame, l.at, l.at + 6), translate: `${(1 - ramp(frame, l.at, l.at + 8)) * 20}px 0`}}>
						<span style={{color: C.green, fontWeight: 800}}>✓</span>
						<span>{l.text}</span>
					</div>
				) : null,
			)}
		</Card>
	);
};

/** A labelled switch that flips on at `on`. */
export const Toggle: React.FC<{x: number; y: number; w?: number; at: number; on: number; label: string; sub?: string}> = ({x, y, w = 560, at, on, label, sub}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	const t = ramp(frame, on, on + 6);
	return (
		<Card x={x} y={y} w={w} at={at} pad={24} style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
			<div>
				<div style={{fontSize: 34, fontWeight: 800}}>{label}</div>
				{sub ? <div style={{fontSize: 22, opacity: 0.6}}>{sub}</div> : null}
			</div>
			<div style={{width: 110, height: 60, borderRadius: 40, background: t > 0.5 ? C.green : 'rgba(127,127,127,0.35)', position: 'relative'}}>
				<div style={{position: 'absolute', top: 6, left: 6 + t * 50, width: 48, height: 48, borderRadius: 30, background: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,0.3)'}} />
			</div>
		</Card>
	);
};

/** Notification toast sliding down from the top at `at`. */
export const Notification: React.FC<{at: number; title: string; body?: string; icon?: string; y?: number; hold?: number}> = ({at, title, body, icon = '🔔', y = 120, hold = 70}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	if (frame < at || frame > at + hold + 10) return null;
	const inT = ramp(frame, at, at + 8);
	const outT = ramp(frame, at + hold, at + hold + 10);
	return (
		<div
			style={{
				position: 'absolute',
				left: 90,
				top: y,
				width: 900,
				padding: '22px 28px',
				borderRadius: 32,
				background: C.card,
				color: C.cardText,
				border: `4px solid ${C.id === 'night' ? 'rgba(255,255,255,0.12)' : C.line}`,
				boxShadow: '0 16px 40px rgba(0,0,0,0.25)',
				display: 'flex',
				gap: 20,
				alignItems: 'center',
				fontFamily: FONT,
				translate: `0 ${(inT - 1) * 200 - outT * 200}px`,
				opacity: 1 - outT,
			}}
		>
			<div style={{fontSize: 50}}>{icon}</div>
			<div>
				<div style={{fontSize: 32, fontWeight: 800}}>{title}</div>
				{body ? <div style={{fontSize: 26, opacity: 0.7}}>{body}</div> : null}
			</div>
		</div>
	);
};

/** Month calendar whose day cells fill in (a → b). */
export const Calendar: React.FC<Box & {at: number; month: string; days?: number; firstWeekday?: number; filled?: number; a?: number; b?: number}> = ({x, y, w, at, month, days = 30, firstWeekday = 0, filled = 20, a, b}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	const n = Math.round(interpolate(frame, [a ?? at + 6, b ?? at + 50], [0, filled], clamp));
	const cell = (w - 56) / 7;
	const colors = [C.orange, C.teal, C.pink, C.blue, C.yellow, C.purple, C.green];
	return (
		<Card x={x} y={y} w={w} at={at}>
			<div style={{display: 'flex', justifyContent: 'space-between', fontSize: 34, fontWeight: 800}}>
				<span>{month}</span>
				<span style={{color: C.green, fontSize: 26}}>
					{n}/{days} planned
				</span>
			</div>
			<div style={{display: 'grid', gridTemplateColumns: `repeat(7, ${cell}px)`, marginTop: 14}}>
				{Array.from({length: firstWeekday + days}).map((_, i) => {
					const d = i - firstWeekday;
					const on = d >= 0 && d < n;
					return (
						<div key={i} style={{height: cell * 0.9, padding: 4, boxSizing: 'border-box'}}>
							{d >= 0 ? (
								<div style={{height: '100%', borderRadius: 10, background: on ? colors[d % colors.length] : 'rgba(127,127,127,0.12)', fontSize: 18, padding: 4, boxSizing: 'border-box', color: on ? '#fff' : undefined}}>{d + 1}</div>
							) : null}
						</div>
					);
				})}
			</div>
		</Card>
	);
};

/** Vertical list of steps that get checked at given frames. */
export const ProgressSteps: React.FC<Box & {at: number; steps: {text: string; done: number}[]; title?: string}> = ({x, y, w, at, steps, title}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	return (
		<Card x={x} y={y} w={w} at={at}>
			{title ? <div style={{fontSize: 34, fontWeight: 800, marginBottom: 8}}>{title}</div> : null}
			{steps.map((s, i) => {
				const d = frame >= s.done;
				return (
					<div key={i} style={{display: 'flex', alignItems: 'center', gap: 16, marginTop: 12, fontSize: 30, fontWeight: 650, opacity: d ? 1 : 0.55}}>
						<span style={{width: 40, height: 40, borderRadius: 20, display: 'grid', placeItems: 'center', background: d ? C.green : 'transparent', border: `3px solid ${d ? C.green : C.cardText}`, color: '#fff', fontSize: 24}}>
							{d ? '✓' : ''}
						</span>
						{s.text}
					</div>
				);
			})}
		</Card>
	);
};

/** Horizontal labelled progress bar (0..1 between a and b). */
export const ProgressBar: React.FC<{x: number; y: number; w: number; at: number; from?: number; to: number; a?: number; b?: number; label?: string; color?: string}> = ({x, y, w, at, from = 0, to, a, b, label, color}) => {
	const frame = useCurrentFrame();
	const C = usePalette();
	if (frame < at) return null;
	const v = interpolate(frame, [a ?? at, b ?? at + 30], [from, to], {...clamp, easing: EASE_OUT});
	return (
		<div style={{position: 'absolute', left: x, top: y, width: w, fontFamily: FONT}}>
			{label ? <div style={{fontSize: 40, fontWeight: 800, color: C.text, letterSpacing: 2}}>{label}</div> : null}
			<div style={{height: 54, border: `6px solid ${C.line}`, borderRadius: 30, background: C.card, overflow: 'hidden', marginTop: 8}}>
				<div style={{width: `${v * 100}%`, height: '100%', background: color ?? (v > 0.6 ? C.green : C.accent)}} />
			</div>
		</div>
	);
};
