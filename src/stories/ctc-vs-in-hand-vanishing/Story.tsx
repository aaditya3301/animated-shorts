import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {Character} from '../../lib/Character';
import {Camera, Flash} from '../../lib/Camera';
import {At, Confetti, PopIn, Sparkle, Stage, ThoughtBubble} from '../../lib/props';
import {Chip, Stamp, Title} from '../../lib/text';
import {BarChart, Card, ProgressSteps} from '../../lib/ui';
import {Sfx, StoryShell} from '../../lib/Shell';
import {useScene} from '../../lib/timeline';
import {C, FONT, usePalette} from '../../lib/theme';
import {EASE_IN_OUT, EASE_OUT, lerp, pop, ramp, wobble} from '../../lib/motion';
import type {Timeline} from '../../lib/timeline';

const GROUND = 1180;
const INK = '#1B1530';
const clampX = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// ------------------------------------------------------------------ shared bits

/** The "₹50,000 / month" promise bubble. */
const PromiseBubble: React.FC<{x: number; y: number; w?: number; glow?: number; float?: number}> = ({x, y, w = 700, glow = 1, float = 0}) => {
	const frame = useCurrentFrame();
	return (
		<div
			style={{
				position: 'absolute',
				left: x - w / 2,
				top: y + Math.sin(frame * 0.12) * float,
				width: w,
				padding: '14px 20px 6px',
				textAlign: 'center',
				background: '#FFF6D8',
				color: INK,
				border: `8px solid ${INK}`,
				borderRadius: 60,
				fontFamily: FONT,
				fontWeight: 800,
				boxShadow: `0 0 ${60 * glow}px rgba(255,170,60,${0.8 * glow}), 0 10px 0 ${INK}`,
			}}
		>
			<div style={{fontSize: 130, lineHeight: 1.05}}>₹50,000</div>
			<div style={{fontSize: 48, opacity: 0.7, marginTop: -6}}>/ month</div>
		</div>
	);
};

/** Red cross drawn over a box of w×h centred at x,y. */
const RedCross: React.FC<{at: number; x: number; y: number; w: number; h: number}> = ({at, x, y, w, h}) => {
	const frame = useCurrentFrame();
	const t1 = ramp(frame, at, at + 5);
	const t2 = ramp(frame, at + 4, at + 9);
	if (t1 <= 0) return null;
	const L = Math.hypot(w, h);
	return (
		<svg width={w} height={h} style={{position: 'absolute', left: x - w / 2, top: y - h / 2, overflow: 'visible'}}>
			<line x1={0} y1={0} x2={w} y2={h} stroke={C.red} strokeWidth={24} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - t1)} />
			<line x1={w} y1={0} x2={0} y2={h} stroke={C.red} strokeWidth={24} strokeLinecap="round" strokeDasharray={L} strokeDashoffset={L * (1 - t2)} />
		</svg>
	);
};

/** Monthly in-hand figure that ticks down at keyed frames. */
const Monthly: React.FC<{y: number; keys: {at: number; v: number}[]; show?: number}> = ({y, keys, show = 0}) => {
	const frame = useCurrentFrame();
	const {fps} = useScene();
	if (frame < show) return null;
	let v = keys[0].v;
	for (let i = 1; i < keys.length; i++) {
		v = interpolate(frame, [keys[i].at, keys[i].at + 14], [keys[i - 1].v, keys[i].v], {...clampX, easing: EASE_OUT}) * (frame >= keys[i].at ? 1 : 0) + (frame >= keys[i].at ? 0 : v);
	}
	const falling = keys.slice(1).some((k) => frame >= k.at && frame < k.at + 14);
	const s = pop(frame, show, fps, 14);
	return (
		<div style={{position: 'absolute', left: 0, width: 1080, top: y, textAlign: 'center', fontFamily: FONT, scale: String(s), opacity: Math.min(1, s * 2)}}>
			<div style={{fontSize: 34, fontWeight: 700, letterSpacing: 4, color: '#fff', opacity: 0.6}}>IN-HAND / MONTH</div>
			<div style={{fontSize: 120, fontWeight: 800, color: falling ? C.red : C.yellow, lineHeight: 1.05, translate: `0 ${falling ? wobble(frame, 4, 1.4) : 0}px`}}>
				₹{Math.round(v).toLocaleString('en-US')}
			</div>
		</div>
	);
};

const WEDGES = [
	{id: 'var', a0: 0, a1: 36, color: C.orange, label: 'VARIABLE'},
	{id: 'pf', a0: 36, a1: 90, color: C.blue, label: 'PF'},
	{id: 'tax', a0: 90, a1: 144, color: C.pink, label: 'TAX'},
	{id: 'bank', a0: 144, a1: 360, color: C.green, label: 'BANK'},
];

const wedgePath = (r: number, a0: number, a1: number) => {
	const p = (a: number) => [Math.cos(((a - 90) * Math.PI) / 180) * r, Math.sin(((a - 90) * Math.PI) / 180) * r];
	const [x0, y0] = p(a0);
	const [x1, y1] = p(a1);
	return `M 0 0 L ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)} Z`;
};

type WState = {dx?: number; dy?: number; op?: number; rot?: number; scale?: number; dashed?: boolean};

/** Pie chart drawn in the Stage. `sweep` 0..1 draws it; `st` moves individual wedges. */
const Pie: React.FC<{x: number; y: number; r: number; sweep: number; st?: Record<string, WState>; hideBank?: boolean}> = ({x, y, r, sweep, st = {}}) => {
	const P = usePalette();
	return (
		<g transform={`translate(${x} ${y})`}>
			{WEDGES.map((w) => {
				const end = Math.min(w.a1, sweep * 360);
				if (end <= w.a0) return null;
				const s = st[w.id] ?? {};
				const mid = (((w.a0 + w.a1) / 2 - 90) * Math.PI) / 180;
				return (
					<g key={w.id} opacity={s.op ?? 1} transform={`translate(${s.dx ?? 0} ${s.dy ?? 0}) rotate(${s.rot ?? 0}) scale(${s.scale ?? 1})`}>
						<path d={wedgePath(r, w.a0, end)} fill={w.color} stroke={P.line} strokeWidth={7} strokeLinejoin="round" strokeDasharray={s.dashed ? '18 12' : undefined} />
						{end >= w.a1 && w.a1 - w.a0 > 40 ? (
							<text x={Math.cos(mid) * r * 0.62} y={Math.sin(mid) * r * 0.62 + 14} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={w.id === 'bank' ? 44 : 30} fill={INK}>
								{w.label}
							</text>
						) : null}
					</g>
				);
			})}
		</g>
	);
};

const dir = (a0: number, a1: number) => {
	const m = (((a0 + a1) / 2 - 90) * Math.PI) / 180;
	return {x: Math.cos(m), y: Math.sin(m)};
};

// ------------------------------------------------------------------ 1. hook

const Hook: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const not = cue('not');
	const arjun = cue('Arjun');
	const sh = frame >= not ? 1 : 0;
	return (
		<AbsoluteFill>
			<Camera
				keys={[
					{at: 0, zoom: 1},
					{at: cue('₹50,000') - 2, zoom: 1.12, x: 540, y: 560, dur: 20},
					{at: arjun, zoom: 1.3, x: 380, y: 900, dur: 18},
				]}
				kicks={[not]}
			>
				<Stage>
					{/* offer letter */}
					<At x={800} y={1010} rot={6}>
						<rect x={-150} y={-190} width={300} height={380} rx={14} fill="#FFFDF4" stroke={INK} strokeWidth={8} />
						<text y={-135} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={34} fill={INK}>
							OFFER LETTER
						</text>
						{[-90, -50, -10].map((yy, i) => (
							<rect key={i} x={-110} y={yy} width={[220, 180, 200][i]} height={12} rx={6} fill={INK} opacity={0.25} />
						))}
						<g transform="rotate(-10) translate(0 90)">
							<rect x={-125} y={-48} width={250} height={92} rx={12} fill="none" stroke={C.red} strokeWidth={8} />
							<text y={20} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={54} fill={C.red}>
								₹6,00,000
							</text>
						</g>
					</At>
					<Character
						x={320}
						y={GROUND}
						scale={1.2}
						preset="arjun"
						keys={[
							{at: 0, pose: 'cheer', face: 'happy', look: [0.2, -0.8]},
							{at: not, pose: 'shrug', face: 'shock', look: [0.2, -0.8]},
							{at: arjun + 6, pose: 'idle', face: 'confused', look: [0.6, -0.4]},
						]}
					/>
				</Stage>
				<PromiseBubble x={540} y={470} float={sh ? 3 : 8} glow={sh ? 0.3 : 1} />
				<RedCross at={not} x={540} y={560} w={700} h={230} />
				<Stamp text="NOT TRUE" at={not + 10} x={760} y={800} size={74} rot={-8} />
			</Camera>
			<Sfx name="riser" at={0} volume={0.3} />
			<Sfx name="stamp" at={not} volume={0.7} />
			<Sfx name="thud" at={not + 10} volume={0.4} />
			<Sfx name="whoosh" at={arjun - 4} volume={0.3} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 2. rehook

const Rehook: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const rent = cue('Rent');
	const phone = cue('phone');
	const mom = cue('mom');
	const van = cue('vanish');
	const flick = frame >= van && frame < van + 16 ? (Math.floor((frame - van) / 3) % 2 ? 0.2 : 1) : 1;
	const chunk = ramp(frame, van + 6, van + 40, Easing.in(Easing.quad));
	const chips = [
		{t: 'RENT', at: rent, bg: C.teal, y: 700, x: 300, rot: -4},
		{t: 'PHONE EMI', at: phone, bg: C.yellow, y: 840, x: 350, rot: 3},
		{t: 'TREAT FOR MOM', at: mom - 4, bg: C.pink, y: 980, x: 400, rot: -3},
	];
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: van - 2, zoom: 1.25, x: 540, y: 520, dur: 16}]} kicks={[van + 6]}>
				<Stage>
					<Character
						x={820}
						y={GROUND}
						scale={1.1}
						preset="arjun"
						facing={-1}
						keys={[
							{at: 0, pose: 'think', face: 'happy', look: [-0.6, -1]},
							{at: mom, pose: 'cheer', face: 'happy', look: [-0.6, -0.5]},
							{at: van, pose: 'idle', face: 'shock', look: [-0.5, -0.8]},
						]}
					/>
					{frame >= cue('head') ? (
						<At x={520} y={840} scale={pop(frame, cue('head'), fps) * 1.15}>
							<ThoughtBubble w={640} h={470} />
						</At>
					) : null}
				</Stage>
				{chips.map((c) => (
					<Chip key={c.t} text={c.t} at={c.at} x={c.x + 100} y={c.y} bg={c.bg} color={INK} size={54} rot={c.rot} />
				))}
				<div style={{position: 'absolute', left: 0, width: 1080, top: 410, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 130, color: C.yellow, opacity: flick}}>₹50,000</div>
				{frame >= van + 6 ? (
					<div
						style={{
							position: 'absolute',
							left: 640,
							top: 450 + chunk * 260,
							rotate: `${chunk * 24}deg`,
							fontFamily: FONT,
							fontWeight: 800,
							fontSize: 78,
							color: C.red,
							background: C.white,
							border: `6px solid ${INK}`,
							borderRadius: 18,
							padding: '6px 18px 0',
							opacity: 1 - chunk,
						}}
					>
						−₹10,000
					</div>
				) : null}
			</Camera>
			<Sfx name="pop" at={rent} volume={0.45} />
			<Sfx name="pop" at={phone} volume={0.45} />
			<Sfx name="pop" at={mom - 4} volume={0.45} />
			<Sfx name="riser" at={van - 14} volume={0.35} />
			<Sfx name="swoosh" at={van + 6} volume={0.5} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 3. pie

const PieScene: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, fps} = useScene();
	const sweep = ramp(frame, cue('CTC'), cue('pie') + 6, EASE_IN_OUT);
	const cut = ramp(frame, cue('slices'), cue('slices') + 12, EASE_OUT);
	const st: Record<string, WState> = {};
	WEDGES.slice(0, 3).forEach((w) => {
		const d = dir(w.a0, w.a1);
		st[w.id] = {dx: d.x * 42 * cut, dy: d.y * 42 * cut};
	});
	const bank = pop(frame, cue('bank'), fps);
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('whole'), zoom: 1.15, x: 480, y: 780, dur: 18}, {at: cue('slices') - 2, zoom: 1.0, dur: 14}]} kicks={[cue('slices')]}>
				<Stage>
					<Pie x={480} y={800} r={290} sweep={sweep} st={st} />
					{/* bank waiting with a plate */}
					{frame >= cue('bank') ? (
						<At x={900} y={1090} scale={bank * 0.8}>
							<path d="M -90 -20 L 0 -90 L 90 -20 Z" fill={C.white} stroke={INK} strokeWidth={7} strokeLinejoin="round" />
							<rect x={-76} y={-20} width={152} height={100} fill={C.white} stroke={INK} strokeWidth={7} />
							{[-46, 0, 46].map((xx) => (
								<rect key={xx} x={xx - 9} y={-6} width={18} height={70} fill={C.blue} />
							))}
							<text y={-38} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={30} fill={INK}>
								BANK
							</text>
							<ellipse cx={0} cy={118} rx={80} ry={20} fill={C.white} stroke={INK} strokeWidth={6} />
						</At>
					) : null}
				</Stage>
				<Card x={290} y={410} w={500} at={cue('CTC')} pad={16} style={{textAlign: 'center'}}>
					<div style={{fontSize: 40, fontWeight: 700, opacity: 0.7}}>CTC / YEAR</div>
					<div style={{fontSize: 96, fontWeight: 800, lineHeight: 1}}>₹6L</div>
				</Card>
			</Camera>
			<Sfx name="whoosh" at={cue('CTC')} volume={0.35} />
			<Sfx name="ding" at={cue('pie') + 4} volume={0.45} />
			<Sfx name="thud" at={cue('slices')} volume={0.55} />
			<Sfx name="pop" at={cue('bank')} volume={0.4} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 4. variable

const VariableScene: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const lift = ramp(frame, cue('Slice'), cue('Slice') + 16, EASE_OUT);
	const faded = ramp(frame, cue('paid'), cue('paid') + 10);
	const d = dir(0, 36);
	const st: Record<string, WState> = {
		var: {dx: d.x * 150 * lift, dy: d.y * 150 * lift - 20 * lift, op: 1 - faded * 0.55, dashed: faded > 0.5},
		pf: {dx: dir(36, 90).x * 40, dy: dir(36, 90).y * 40},
		tax: {dx: dir(90, 144).x * 40, dy: dir(90, 144).y * 40},
	};
	const tgt = cue('targets');
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('60,000') - 2, zoom: 1.3, x: 680, y: 560, dur: 16}, {at: tgt + 10, zoom: 1.05, x: 540, y: 800, dur: 20}]} kicks={[cue('paid')]}>
				<Stage>
					<Pie x={440} y={900} r={270} sweep={1} st={st} />
					{frame >= tgt - 6 ? (
						<PopIn at={tgt - 6} x={880} y={760} scale={0.9}>
							{[78, 54, 30].map((r, i) => (
								<circle key={r} r={r} fill={i % 2 ? C.red : C.white} stroke={INK} strokeWidth={6} />
							))}
							<circle r={8} fill={INK} />
						</PopIn>
					) : null}
				</Stage>
				<Chip text="VARIABLE ₹60,000" at={cue('variable')} x={640} y={470} bg={C.orange} color={INK} size={60} rot={-2} />
				{frame >= cue('paid') ? (
					<Chip text="ONLY IF TARGETS HIT" at={cue('paid')} x={690} y={590} bg={C.white} color={INK} size={40} rot={2} />
				) : null}
				<Monthly y={1020} show={cue('60,000')} keys={[{at: 0, v: 50000}, {at: cue('hit') - 2, v: 45000}]} />
			</Camera>
			<Sfx name="swoosh" at={cue('Slice')} volume={0.4} />
			<Sfx name="pop" at={cue('variable')} volume={0.45} />
			<Sfx name="click" at={tgt} volume={0.45} />
			<Sfx name="thud" at={cue('hit') - 2} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 5. pf

const PfScene: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const slide = ramp(frame, cue('PF') - 4, cue('Your') + 6, EASE_IN_OUT);
	const share1 = cue('share');
	const share2 = cue('share', 1);
	const lock = ramp(frame, cue('locked'), cue('locked') + 6, EASE_OUT);
	const coin = (at: number, i: number) => {
		const t = ramp(frame, at - 2, at + 14, Easing.in(Easing.quad));
		if (frame < at - 2 || t >= 1) return null;
		return (
			<g key={i} transform={`translate(${760 + i * 40} ${lerp(560, 800, t)})`} opacity={1 - t * 0.2}>
				<circle r={34} fill={C.yellow} stroke={INK} strokeWidth={6} />
				<text y={12} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={34} fill="#8A6A00">
					₹
				</text>
			</g>
		);
	};
	const wd = dir(36, 90);
	const st: Record<string, WState> = {
		var: {op: 0.25, dashed: true},
		pf: {dx: lerp(wd.x * 10, 380, slide), dy: lerp(wd.y * 10, 40, slide), scale: lerp(1, 0.55, slide), op: 1 - ramp(frame, cue('Your') + 4, cue('Your') + 10)},
		tax: {dx: dir(90, 144).x * 30, dy: dir(90, 144).y * 30},
	};
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('locked') - 2, zoom: 1.35, x: 760, y: 900, dur: 14}]} kicks={[cue('locked') + 2]}>
				<Stage>
					<Pie x={340} y={900} r={250} sweep={1} st={st} />
					{/* padlocked piggy bank */}
					<At x={770} y={960} scale={1.1}>
						<ellipse rx={150} ry={110} fill={C.pink} stroke={INK} strokeWidth={8} />
						<circle cx={-120} cy={-18} r={36} fill={C.pink} stroke={INK} strokeWidth={7} />
						<path d="M 80 -95 L 110 -150 L 130 -80 Z" fill={C.pink} stroke={INK} strokeWidth={7} strokeLinejoin="round" />
						<circle cx={-75} cy={-35} r={9} fill={INK} />
						<rect x={-30} y={-112} width={70} height={12} rx={6} fill={INK} />
						{[-80, 60].map((xx) => (
							<rect key={xx} x={xx} y={90} width={36} height={52} rx={10} fill={C.pink} stroke={INK} strokeWidth={7} />
						))}
						<text x={20} y={30} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={64} fill={INK}>
							PF
						</text>
						<g transform={`translate(10 ${lerp(-70, 0, 1)})`} opacity={ramp(frame, cue('locked') - 12, cue('locked') - 4)}>
							<path d={`M -26 ${-120 - (1 - lock) * 26} L -26 -150 A 26 26 0 0 1 26 -150 L 26 ${-120 - (1 - lock) * 26}`} fill="none" stroke={INK} strokeWidth={12} />
							<rect x={-46} y={-122} width={92} height={70} rx={14} fill={lock > 0.5 ? C.green : C.yellow} stroke={INK} strokeWidth={8} />
						</g>
					</At>
					{coin(share1, 0)}
					{coin(share2, 1)}
				</Stage>
				<Chip text="YOUR SHARE" at={share1 - 2} x={300} y={500} bg={C.teal} color={INK} size={50} rot={-3} />
				<Chip text="COMPANY'S SHARE" at={share2 - 2} x={400} y={610} bg={C.yellow} color={INK} size={50} rot={3} />
				<Monthly y={1190} show={0} keys={[{at: 0, v: 45000}, {at: cue('locked') + 6, v: 42000}]} />
			</Camera>
			<Sfx name="swoosh" at={cue('PF') - 4} volume={0.4} />
			<Sfx name="ding" at={share1} volume={0.4} />
			<Sfx name="ding" at={share2} volume={0.4} />
			<Sfx name="click" at={cue('locked')} volume={0.7} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 6. tax

const TaxScene: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const snip = cue('out');
	const open = Math.abs(Math.sin(ramp(frame, snip - 10, snip + 8) * Math.PI * 2)) * 0.5 + (frame < snip ? 0.4 : 0);
	const fall = ramp(frame, snip + 6, snip + 34, Easing.in(Easing.quad));
	const td = dir(90, 144);
	const st: Record<string, WState> = {
		var: {op: 0.2, dashed: true},
		pf: {op: 0.2},
		tax: {dx: td.x * 40 + fall * 120, dy: td.y * 40 + fall * 700, rot: fall * 50, op: 1 - fall * 0.8},
	};
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('deductions') - 2, zoom: 1.2, x: 520, y: 850, dur: 16}, {at: cue('rupee') - 8, zoom: 1.1, x: 300, y: 1050, dur: 18}]} kicks={[snip]}>
				<Stage>
					<Pie x={560} y={870} r={250} sweep={1} st={st} />
					{/* scissors */}
					{frame >= cue('come') - 4 && frame < snip + 30 ? (
						<At x={720} y={920} rot={-35} scale={ramp(frame, cue('come') - 4, cue('come') + 4)}>
							<g transform={`rotate(${-open * 28})`}>
								<rect x={-130} y={-8} width={150} height={16} rx={8} fill="#CFD6E4" stroke={INK} strokeWidth={6} />
								<circle cx={50} cy={-6} r={26} fill="none" stroke={C.red} strokeWidth={10} />
							</g>
							<g transform={`rotate(${open * 28})`}>
								<rect x={-130} y={-8} width={150} height={16} rx={8} fill="#CFD6E4" stroke={INK} strokeWidth={6} />
								<circle cx={50} cy={6} r={26} fill="none" stroke={C.red} strokeWidth={10} />
							</g>
						</At>
					) : null}
					{/* empty plate + Arjun */}
					<ellipse cx={200} cy={1140} rx={110} ry={26} fill={C.white} stroke={INK} strokeWidth={7} />
					<ellipse cx={200} cy={1136} rx={70} ry={14} fill="none" stroke={INK} strokeWidth={4} opacity={0.3} />
					<Character
						x={820}
						y={GROUND}
						scale={0.95}
						preset="arjun"
						facing={-1}
						keys={[
							{at: 0, pose: 'idle', face: 'neutral', look: [-0.6, 0.2]},
							{at: snip, pose: 'idle', face: 'worried', look: [-0.8, 0.5]},
							{at: cue('rupee'), pose: 'slump', face: 'sad', look: [-1, 0.6]},
						]}
					/>
				</Stage>
				<Chip text="TAX + DEDUCTIONS" at={cue('tax')} x={540} y={470} bg={C.pink} color={INK} size={60} rot={-2} />
				<Monthly y={1245} show={0} keys={[{at: 0, v: 42000}, {at: snip + 10, v: 40000}]} />
			</Camera>
			<Sfx name="pop" at={cue('tax')} volume={0.4} />
			<Sfx name="tick" at={snip - 6} volume={0.4} />
			<Sfx name="tick" at={snip} volume={0.5} />
			<Sfx name="swoosh" at={snip + 8} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 7. aha

const Aha: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const roll = cue('about');
	const v = interpolate(frame, [roll, cue('40,000') + 6], [50000, 40000], {...clampX, easing: EASE_IN_OUT});
	const gap = cue('ten');
	const g = pop(frame, gap, fps, 12);
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: gap - 2, zoom: 1.18, x: 540, y: 760, dur: 16}]} kicks={[cue('40,000')]}>
				<Stage>
					<Character
						x={190}
						y={GROUND}
						scale={0.72}
						preset="arjun"
						keys={[
							{at: 0, pose: 'idle', face: 'shock', look: [0.6, -0.6]},
							{at: roll, pose: 'think', face: 'confused', look: [0.6, -0.6]},
							{at: gap, pose: 'cheer', face: 'smug', look: [0.6, -0.3]},
						]}
					/>
				</Stage>
				<div style={{position: 'absolute', left: 0, width: 1080, top: 400, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: 120, lineHeight: 1.05, color: v < 49000 ? C.red : C.yellow}}>
					₹{Math.round(v).toLocaleString('en-US')}
				</div>
				<BarChart x={190} y={560} w={700} h={400} at={cue('So') + 4} values={[50, 40]} highlight={[1]} median={false} label="PROMISED vs IN-HAND" topLabel="₹ thousand" />
				{frame >= gap ? (
					<div style={{position: 'absolute', left: 880, top: 640, scale: String(g), transformOrigin: 'left center', fontFamily: FONT}}>
						<div style={{width: 18, height: 190, borderRight: `10px solid ${C.red}`, borderTop: `10px solid ${C.red}`, borderBottom: `10px solid ${C.red}`, borderRadius: '0 18px 18px 0', position: 'absolute', left: -6, top: 0}} />
					</div>
				) : null}
				<Chip text="−₹10,000" at={gap} x={900} y={1030} bg={C.red} color={C.white} size={64} rot={-4} />
			</Camera>
			<Sfx name="riser" at={roll - 12} volume={0.35} />
			<Sfx name="thud" at={cue('40,000')} volume={0.55} />
			<Sfx name="pop" at={gap} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 8. sam

const SamScene: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, fps} = useScene();
	const enter = ramp(frame, 2, 22, EASE_OUT);
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('variable') - 2, zoom: 1.12, x: 540, y: 560, dur: 18}]}>
				<ProgressSteps
					x={110}
					y={410}
					w={860}
					at={cue('Check') - 4}
					title="SALARY BREAKUP"
					steps={[
						{text: 'Variable pay', done: cue('variable')},
						{text: 'PF (both shares)', done: cue('PF')},
						{text: 'Deductions', done: cue('deductions')},
					]}
				/>
				<Stage>
					<Character
						x={300}
						y={GROUND}
						scale={1.05}
						preset="arjun"
						keys={[
							{at: 0, pose: 'idle', face: 'neutral', look: [0.8, -0.2]},
							{at: cue('Check'), pose: 'think', face: 'determined', look: [0.2, -1]},
							{at: cue('deductions'), pose: 'cheer', face: 'happy', look: [0.2, -0.6]},
						]}
					/>
					<g transform={`translate(${lerp(1400, 780, enter)} 0)`}>
						<Character
							x={0}
							y={GROUND}
							scale={1.05}
							preset="sam"
							facing={-1}
							talking
							keys={[
								{at: 0, pose: 'walk', face: 'smug'},
								{at: 24, pose: 'point', face: 'smug'},
								{at: cue('Check'), pose: 'pointUp', face: 'determined'},
							]}
						/>
						<g transform={`translate(-90 ${GROUND - 210}) rotate(-8)`}>
							<rect width={90} height={120} rx={8} fill="#B8864B" stroke={INK} strokeWidth={6} />
							<rect x={12} y={14} width={66} height={96} fill={C.white} />
							{[34, 56, 78].map((yy) => (
								<rect key={yy} x={20} y={yy} width={50} height={7} fill={INK} opacity={0.4} />
							))}
						</g>
					</g>
				</Stage>
			</Camera>
			<Sfx name="swoosh" at={2} volume={0.35} />
			<Sfx name="pop" at={cue('Check') - 4} volume={0.4} />
			<Sfx name="tick" at={cue('variable')} volume={0.5} />
			<Sfx name="tick" at={cue('PF')} volume={0.5} />
			<Sfx name="success" at={cue('deductions')} volume={0.5} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 9. CTA

const Cta: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const send = cue('Send');
	const not = cue('not');
	const p = pop(frame, send, fps);
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('6') - 2, zoom: 1.12, x: 540, y: 620, dur: 18}]} kicks={[not]}>
				<div
					style={{
						position: 'absolute',
						left: 540,
						top: 430,
						translate: '-50% -50%',
						scale: String(p * (1 + Math.sin((frame - send) * 0.3) * 0.03)),
						fontFamily: FONT,
						fontWeight: 800,
						fontSize: 72,
						color: C.white,
						background: C.blue,
						border: `8px solid ${INK}`,
						borderRadius: 999,
						padding: '14px 56px 4px',
						boxShadow: `0 10px 0 ${INK}`,
						whiteSpace: 'nowrap',
					}}
				>
					➤ SEND TO A FRIEND
				</div>
				{frame >= cue('6') - 2 ? (
					<>
						<PromiseBubble x={540} y={560} w={560} glow={0.4} />
						<RedCross at={not} x={540} y={680} w={560} h={190} />
					</>
				) : null}
				<Stage>
					<Character x={290} y={GROUND} scale={1.05} preset="arjun" keys={[{at: 0, pose: 'wave', face: 'happy'}, {at: not, pose: 'pointUp', face: 'wink'}]} />
					<Character x={790} y={GROUND} scale={1.05} preset="sam" facing={-1} keys={[{at: 0, pose: 'wave', face: 'happy'}, {at: not, pose: 'cheer', face: 'wink'}]} />
					<PopIn at={send + 6} x={130} y={780}>
						<Sparkle size={36} />
					</PopIn>
					<PopIn at={send + 10} x={950} y={820}>
						<Sparkle size={30} color={C.teal} />
					</PopIn>
					<Confetti at={not + 20} x={540} y={900} count={50} />
				</Stage>
			</Camera>
			<Flash at={not} len={4} strength={0.3} />
			<Sfx name="pop" at={send} volume={0.45} />
			<Sfx name="success" at={cue('friend')} volume={0.4} />
			<Sfx name="stamp" at={not} volume={0.6} />
		</AbsoluteFill>
	);
};

export const scenes = {
	hook: Hook,
	rehook: Rehook,
	pie: PieScene,
	variable: VariableScene,
	pf: PfScene,
	tax: TaxScene,
	aha: Aha,
	sam: SamScene,
	cta: Cta,
};

export const Story: React.FC<{timeline: Timeline; music?: string}> = ({timeline, music}) => (
	<StoryShell timeline={timeline} scenes={scenes} music={music} musicVolume={0.09} />
);
