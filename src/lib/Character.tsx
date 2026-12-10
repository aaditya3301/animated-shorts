import React, {useContext} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {usePalette} from './theme';
import {EASE_IN_OUT, ramp} from './motion';
import {SceneCtx} from './timeline';
import {CAST, CastName} from './cast';

/**
 * A reusable cartoon character drawn in SVG. Use inside <Stage>.
 *
 * Angles are in degrees: 0 = pointing straight down, 90 = screen-right,
 * -90 = screen-left, 180 = straight up. Elbow/knee angles add to the upper limb.
 *
 *   <Character x={540} y={1180} preset="meera" keys={[
 *     {at: 0, pose: 'idle', face: 'bored'},
 *     {at: cue('phone'), pose: 'holdPhone', face: 'happy'},
 *   ]} hands={{r: <Phone />}} talking />
 */

export type Face =
	| 'neutral'
	| 'happy'
	| 'sad'
	| 'shock'
	| 'bored'
	| 'determined'
	| 'wink'
	| 'angry'
	| 'confused'
	| 'smug'
	| 'cry'
	| 'sleepy'
	| 'laugh'
	| 'worried';

export type Look = {
	skin?: string;
	shirt?: string;
	limbs?: string; // colour of arms/legs (defaults to the outline colour)
	hair?: 'tuft' | 'bob' | 'bun' | 'curly' | 'long' | 'spiky' | 'side' | 'bald';
	hairColor?: string;
	hat?: 'none' | 'cap' | 'beanie' | 'fedora' | 'turban';
	hatColor?: string;
	glasses?: boolean;
	beard?: 'none' | 'stubble' | 'full';
	mustache?: boolean;
	headShape?: number; // superellipse exponent: 2 = round … 2.6 = squarish
	headW?: number; // width multiplier (1 = default)
	headH?: number;
	body?: number; // torso width multiplier
	blush?: boolean;
	bindi?: boolean;
};

type Pose = {
	l: [number, number];
	r: [number, number];
	ll: [number, number];
	rl: [number, number];
	lean: number;
	tilt: number;
	drop: number;
	lift: number; // whole body up (jump)
};

const base: Pose = {l: [-14, -8], r: [14, 8], ll: [-7, 2], rl: [7, -2], lean: 0, tilt: 0, drop: 0, lift: 0};

export const POSES = {
	idle: (f: number): Pose => ({...base, l: [-14 + Math.sin(f * 0.08) * 2, -8], r: [14 - Math.sin(f * 0.08) * 2, 8]}),
	slump: (): Pose => ({...base, l: [-4, 0], r: [4, 0], tilt: 14, drop: 10}),
	cheer: (f: number): Pose => ({...base, l: [-150 + Math.sin(f * 0.5) * 10, -25], r: [150 - Math.sin(f * 0.5) * 10, 25], ll: [-16, 0], rl: [16, 0]}),
	wave: (f: number): Pose => ({...base, r: [140, 25 + Math.sin(f * 0.45) * 28]}),
	point: (): Pose => ({...base, r: [95, -6], tilt: -4}),
	pointLeft: (): Pose => ({...base, l: [-95, 6], tilt: 4}),
	pointUp: (): Pose => ({...base, r: [160, 10], tilt: -6}),
	holdPhone: (): Pose => ({...base, r: [22, 122], tilt: 8}),
	type: (f: number): Pose => ({...base, l: [-32, 72 + Math.sin(f * 1.1) * 6], r: [32, -72 + Math.cos(f * 1.3) * 6], tilt: 6}),
	push: (f: number): Pose => ({...base, l: [82, 8], r: [96, -6], lean: 16, ll: [-22 + Math.sin(f * 0.3) * 10, 12], rl: [20 - Math.sin(f * 0.3) * 10, -12]}),
	shrug: (): Pose => ({...base, l: [-55, -80], r: [55, 80], tilt: 6}),
	think: (): Pose => ({...base, r: [20, 150], tilt: -7}),
	walk: (f: number): Pose => ({
		...base,
		l: [-14 - Math.sin(f * 0.35) * 18, -10],
		r: [14 - Math.sin(f * 0.35) * 18, 10],
		ll: [Math.sin(f * 0.35) * 24, Math.max(0, -Math.sin(f * 0.35)) * 30],
		rl: [-Math.sin(f * 0.35) * 24, -Math.max(0, Math.sin(f * 0.35)) * 30],
	}),
	run: (f: number): Pose => ({
		...base,
		lean: 12,
		l: [-40 - Math.sin(f * 0.6) * 50, -70],
		r: [40 - Math.sin(f * 0.6) * 50, 70],
		ll: [Math.sin(f * 0.6) * 45, Math.max(0, -Math.sin(f * 0.6)) * 70],
		rl: [-Math.sin(f * 0.6) * 45, Math.max(0, Math.sin(f * 0.6)) * 70],
		lift: Math.abs(Math.sin(f * 0.6)) * 10,
	}),
	sit: (): Pose => ({...base, l: [-20, 40], r: [20, -40], ll: [-80, -80], rl: [-70, -90], drop: 0, lift: -62}),
	facepalm: (): Pose => ({...base, r: [10, 168], tilt: 12, drop: 6}),
	carry: (): Pose => ({...base, l: [-25, 95], r: [25, -95], tilt: 0}),
	jump: (f: number): Pose => ({...base, l: [-150, -20], r: [150, 20], ll: [-30, 50], rl: [30, -50], lift: 40 + Math.sin(f * 0.4) * 20}),
	crossArms: (): Pose => ({...base, l: [-30, 115], r: [30, -115], tilt: -3}),
} satisfies Record<string, (f: number) => Pose>;

export type PoseName = keyof typeof POSES;
export type Key = {at: number; pose?: PoseName; face?: Face; look?: [number, number]};

const BLEND = 7;

const mixPose = (a: Pose, b: Pose, t: number): Pose => {
	const m = (x: number, y: number) => x + (y - x) * t;
	const m2 = (x: [number, number], y: [number, number]): [number, number] => [m(x[0], y[0]), m(x[1], y[1])];
	return {l: m2(a.l, b.l), r: m2(a.r, b.r), ll: m2(a.ll, b.ll), rl: m2(a.rl, b.rl), lean: m(a.lean, b.lean), tilt: m(a.tilt, b.tilt), drop: m(a.drop, b.drop), lift: m(a.lift, b.lift)};
};

const resolve = (keys: Key[], frame: number) => {
	const sorted = [...keys].sort((x, y) => x.at - y.at);
	let pose: PoseName = 'idle';
	let prevPose: PoseName = 'idle';
	let poseAt = -999;
	let face: Face = 'neutral';
	let look: [number, number] = [0, 0];
	let prevLook: [number, number] = [0, 0];
	let lookAt = -999;
	for (const k of sorted) {
		if (k.at > frame) break;
		if (k.pose && k.pose !== pose) {
			prevPose = pose;
			pose = k.pose;
			poseAt = k.at;
		}
		if (k.face) face = k.face;
		if (k.look) {
			prevLook = look;
			look = k.look;
			lookAt = k.at;
		}
	}
	const t = ramp(frame, poseAt, poseAt + BLEND, EASE_IN_OUT);
	const p = mixPose(POSES[prevPose](frame), POSES[pose](frame), t);
	const lt = ramp(frame, lookAt, lookAt + 5, EASE_IN_OUT);
	const lk: [number, number] = [prevLook[0] + (look[0] - prevLook[0]) * lt, prevLook[1] + (look[1] - prevLook[1]) * lt];
	return {p, face, look: lk};
};

const rad = (d: number) => (d * Math.PI) / 180;
const step = (o: [number, number], ang: number, len: number): [number, number] => [o[0] + Math.sin(rad(ang)) * len, o[1] + Math.cos(rad(ang)) * len];

/** Superellipse outline (n = 2 is an ellipse; larger n gets squarer). */
const superellipse = (rx: number, ry: number, n: number) => {
	const pts: string[] = [];
	for (let i = 0; i < 48; i++) {
		const a = (i / 48) * Math.PI * 2;
		const c = Math.cos(a);
		const s = Math.sin(a);
		const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * rx;
		const y = Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * ry;
		pts.push(`${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`);
	}
	return pts.join(' ') + ' Z';
};

const UPPER = 70;
const FORE = 64;
const THIGH = 78;
const SHIN = 78;
const TORSO = 128;
const HEAD_R = 60;

/** Is a narration word being spoken right now (for the talking mouth)? */
const useMouth = (talking: boolean | undefined, frame: number) => {
	const scene = useContext(SceneCtx);
	const {fps} = useVideoConfig();
	if (!talking || !scene) return 0;
	const t = scene.start + frame / fps;
	const w = scene.words.find((x) => t >= x.s && t <= x.e);
	if (!w) return 0;
	return 0.35 + 0.65 * Math.abs(Math.sin((t - w.s) * 22));
};

export const Character: React.FC<{
	x: number;
	y: number;
	scale?: number;
	facing?: 1 | -1;
	keys?: Key[];
	/** a named cast member from src/lib/cast.ts */
	preset?: CastName;
	look?: Look;
	/** legacy shortcut for look.shirt */
	shirt?: string;
	hands?: {l?: React.ReactNode; r?: React.ReactNode};
	/** mouth moves while narration words are spoken */
	talking?: boolean;
	spin?: number;
	opacity?: number;
	seed?: number;
}> = ({x, y, scale = 1, facing = 1, keys = [{at: 0}], preset, look: lookProp, shirt, hands, talking, spin = 0, opacity = 1, seed = 0}) => {
	const frame = useCurrentFrame();
	const P = usePalette();
	const look: Look = {...(preset ? CAST[preset].look : {}), ...lookProp, ...(shirt ? {shirt} : {})};
	const {p, face, look: gaze} = resolve(keys, frame);
	const mouth = useMouth(talking, frame);

	const skin = look.skin ?? P.skin;
	const shirtC = look.shirt ?? P.orange;
	const limb = look.limbs ?? P.line;
	const bodyW = look.body ?? 1;

	const breathe = Math.sin(frame * 0.1 + seed) * 2.5;
	const hip: [number, number] = [0, -(THIGH + SHIN) + 6 - p.lift];
	const torsoUp = 180 - p.lean;
	const neck = step(hip, torsoUp, TORSO + breathe * 0.4);
	const shoulder = step(hip, torsoUp, TORSO - 18 + breathe * 0.4);
	const headC = step(hip, torsoUp, TORSO + HEAD_R + 2 + breathe * 0.5);
	headC[1] += p.drop;

	const down = -p.lean;
	const arm = (a: [number, number]) => {
		const e = step(shoulder, a[0] + down, UPPER);
		const h = step(e, a[0] + a[1] + down, FORE);
		return {e, h};
	};
	const leg = (a: [number, number]) => {
		const k = step(hip, a[0], THIGH);
		const f = step(k, a[0] + a[1], SHIN);
		return {k, f};
	};
	const la = arm(p.l);
	const ra = arm(p.r);
	const ll = leg(p.ll);
	const rl = leg(p.rl);
	const line = (pts: [number, number][]) => pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join(' ');

	return (
		<g transform={`translate(${x} ${y}) scale(${scale * facing} ${scale}) rotate(${spin})`} opacity={opacity}>
			<ellipse cx={0} cy={4} rx={70} ry={12} fill={P.shadow} />
			{[ll, rl].map((g, i) => (
				<g key={i}>
					<path d={line([hip, g.k, g.f])} stroke={limb} strokeWidth={15} fill="none" strokeLinecap="round" strokeLinejoin="round" />
					<ellipse cx={g.f[0] + (i ? 10 : -10)} cy={g.f[1] - 2} rx={20} ry={11} fill={limb} />
				</g>
			))}
			<path d={line([hip, neck])} stroke={P.line} strokeWidth={98 * bodyW} strokeLinecap="round" />
			<path d={line([hip, neck])} stroke={shirtC} strokeWidth={84 * bodyW} strokeLinecap="round" />
			{[la, ra].map((g, i) => (
				<g key={i}>
					<path d={line([shoulder, g.e, g.h])} stroke={limb} strokeWidth={14} fill="none" strokeLinecap="round" strokeLinejoin="round" />
					<circle cx={g.h[0]} cy={g.h[1]} r={11} fill={skin} stroke={P.line} strokeWidth={6} />
				</g>
			))}
			<g transform={`translate(${headC[0]} ${headC[1]}) rotate(${p.tilt + Math.sin(frame * 0.07 + seed) * 2})`}>
				<Head look={look} skin={skin} face={face} gaze={gaze} frame={frame} seed={seed} mouth={mouth} />
			</g>
			{hands?.l ? <g transform={`translate(${la.h[0]} ${la.h[1]})`}>{hands.l}</g> : null}
			{hands?.r ? <g transform={`translate(${ra.h[0]} ${ra.h[1]})`}>{hands.r}</g> : null}
		</g>
	);
};

const Head: React.FC<{look: Look; skin: string; face: Face; gaze: [number, number]; frame: number; seed: number; mouth: number}> = ({look, skin, face, gaze, frame, seed, mouth}) => {
	const P = usePalette();
	const rx = HEAD_R * (look.headW ?? 1);
	const ry = HEAD_R * (look.headH ?? 1);
	const n = look.headShape ?? 2;
	const hc = look.hairColor ?? P.hair;
	const hair = look.hair ?? 'tuft';
	const sw = 6;
	return (
		<g>
			{/* hair behind the head */}
			{hair === 'long' ? <path d={`M ${-rx - 6} -10 C ${-rx - 14} 60, ${-rx + 4} 95, ${-rx + 22} 92 L ${rx - 22} 92 C ${rx - 4} 95, ${rx + 14} 60, ${rx + 6} -10 Z`} fill={hc} stroke={P.line} strokeWidth={sw} /> : null}
			{hair === 'bob' ? <path d={`M ${-rx - 8} -8 L ${-rx - 6} 46 Q ${-rx + 10} 58 ${-rx + 20} 40 L ${rx - 20} 40 Q ${rx - 10} 58 ${rx + 6} 46 L ${rx + 8} -8 Z`} fill={hc} stroke={P.line} strokeWidth={sw} /> : null}
			{hair === 'bun' ? <circle cx={0} cy={-ry - 14} r={24} fill={hc} stroke={P.line} strokeWidth={sw} /> : null}
			<path d={superellipse(rx, ry, n)} fill={skin} stroke={P.line} strokeWidth={8} />
			<HairTop hair={hair} rx={rx} ry={ry} color={hc} line={P.line} />
			<Hat look={look} rx={rx} ry={ry} />
			<FaceParts face={face} look={gaze} frame={frame} seed={seed} mouth={mouth} ink={P.faceInk} skinLook={look} />
		</g>
	);
};

const HairTop: React.FC<{hair: NonNullable<Look['hair']>; rx: number; ry: number; color: string; line: string}> = ({hair, rx, ry, color, line}) => {
	const sw = 6;
	switch (hair) {
		case 'bald':
			return null;
		case 'curly':
			return (
				<g>
					{[-0.85, -0.5, -0.15, 0.2, 0.55, 0.85].map((k, i) => (
						<circle key={i} cx={k * rx} cy={-ry * 0.72 - Math.cos(k * 1.4) * 14} r={19} fill={color} stroke={line} strokeWidth={5} />
					))}
				</g>
			);
		case 'spiky':
			return (
				<path
					d={`M ${-rx} -8 L ${-rx * 0.8} ${-ry - 18} L ${-rx * 0.45} ${-ry + 2} L ${-rx * 0.15} ${-ry - 26} L ${rx * 0.15} ${-ry + 2} L ${rx * 0.5} ${-ry - 22} L ${rx * 0.7} ${-ry + 4} L ${rx} -10 C ${rx * 0.5} ${-ry * 0.5}, ${-rx * 0.5} ${-ry * 0.5}, ${-rx} -8 Z`}
					fill={color}
					stroke={line}
					strokeWidth={sw}
					strokeLinejoin="round"
				/>
			);
		case 'side':
			return <path d={`M ${-rx + 2} -6 C ${-rx} ${-ry - 10}, ${rx} ${-ry - 6}, ${rx - 2} -14 C ${rx * 0.2} ${-ry * 0.55}, ${-rx * 0.2} -24, ${-rx + 2} -6 Z`} fill={color} stroke={line} strokeWidth={sw} strokeLinejoin="round" />;
		case 'bob':
		case 'long':
		case 'bun':
			return <path d={`M ${-rx - 2} 0 C ${-rx - 4} ${-ry * 1.15}, ${rx + 4} ${-ry * 1.15}, ${rx + 2} 0 C ${rx * 0.4} ${-ry * 0.5}, ${-rx * 0.4} ${-ry * 0.5}, ${-rx - 2} 0 Z`} fill={color} stroke={line} strokeWidth={sw} strokeLinejoin="round" />;
		default:
			return (
				<path
					d={`M ${-rx + 2} -12 C ${-rx - 2} ${-ry - 2}, ${rx * 0.67} ${-ry * 1.33}, ${rx - 2} -18 C ${rx * 0.67} ${-ry * 0.57}, ${rx * 0.33} -30, 6 -44 C -4 -28, ${-rx * 0.5} -30, ${-rx + 2} -12 Z`}
					fill={color}
					stroke={line}
					strokeWidth={sw}
					strokeLinejoin="round"
				/>
			);
	}
};

const Hat: React.FC<{look: Look; rx: number; ry: number}> = ({look, rx, ry}) => {
	const P = usePalette();
	const c = look.hatColor ?? P.blue;
	switch (look.hat) {
		case 'cap':
			return (
				<g>
					<path d={`M ${-rx} ${-ry * 0.35} C ${-rx} ${-ry * 1.25}, ${rx} ${-ry * 1.25}, ${rx} ${-ry * 0.35} Z`} fill={c} stroke={P.line} strokeWidth={6} />
					<path d={`M ${rx * 0.2} ${-ry * 0.38} L ${rx + 34} ${-ry * 0.3} Q ${rx + 40} ${-ry * 0.2} ${rx + 28} ${-ry * 0.16} L ${rx * 0.2} ${-ry * 0.25} Z`} fill={c} stroke={P.line} strokeWidth={6} />
				</g>
			);
		case 'beanie':
			return (
				<g>
					<path d={`M ${-rx - 3} ${-ry * 0.3} C ${-rx} ${-ry * 1.4}, ${rx} ${-ry * 1.4}, ${rx + 3} ${-ry * 0.3} Z`} fill={c} stroke={P.line} strokeWidth={6} />
					<rect x={-rx - 6} y={-ry * 0.42} width={rx * 2 + 12} height={18} rx={8} fill={c} stroke={P.line} strokeWidth={6} />
				</g>
			);
		case 'fedora':
			return (
				<g transform="rotate(-6)">
					<rect x={-rx - 30} y={-ry * 0.62} width={rx * 2 + 60} height={14} rx={7} fill={c} stroke={P.line} strokeWidth={6} />
					<path d={`M ${-rx * 0.75} ${-ry * 0.6} L ${-rx * 0.6} ${-ry * 1.35} Q 0 ${-ry * 1.15} ${rx * 0.6} ${-ry * 1.35} L ${rx * 0.75} ${-ry * 0.6} Z`} fill={c} stroke={P.line} strokeWidth={6} />
				</g>
			);
		case 'turban':
			return (
				<g>
					<path d={`M ${-rx - 4} ${-ry * 0.25} C ${-rx - 10} ${-ry * 1.5}, ${rx + 10} ${-ry * 1.5}, ${rx + 4} ${-ry * 0.25} Q 0 ${-ry * 0.55} ${-rx - 4} ${-ry * 0.25} Z`} fill={c} stroke={P.line} strokeWidth={6} />
					<path d={`M ${-rx * 0.6} ${-ry * 0.5} Q 0 ${-ry * 1.25} ${rx * 0.7} ${-ry * 0.85}`} fill="none" stroke={P.line} strokeWidth={4} opacity={0.5} />
				</g>
			);
		default:
			return null;
	}
};

const FaceParts: React.FC<{face: Face; look: [number, number]; frame: number; seed: number; mouth: number; ink: string; skinLook: Look}> = ({face, look, frame, seed, mouth, ink, skinLook}) => {
	const P = usePalette();
	const blink = face !== 'sleepy' && (frame + seed * 13) % 96 < 3;
	const lx = look[0] * 7;
	const ly = look[1] * 5;
	const closed = face === 'laugh' || face === 'sleepy';
	const eyeRy = blink ? 1.5 : face === 'bored' ? 4 : face === 'shock' ? 12 : 9;
	const eyeRx = face === 'shock' ? 9 : 7.5;

	const brows: Record<Face, [number, number]> = {
		neutral: [0, 0],
		happy: [-3, -2],
		sad: [2, -9],
		shock: [-10, -3],
		bored: [4, 0],
		determined: [3, 9],
		wink: [-2, 0],
		angry: [4, 12],
		confused: [-6, 6],
		smug: [-2, 5],
		cry: [2, -11],
		sleepy: [5, 0],
		laugh: [-6, -3],
		worried: [-3, -10],
	};
	const [bh, bt] = brows[face];

	const talkMouth = mouth > 0 ? <ellipse cx={0} cy={24} rx={11} ry={3 + mouth * 9} fill={ink} /> : null;
	const mouthEl =
		talkMouth ??
		(() => {
			switch (face) {
				case 'happy':
				case 'laugh':
					return <path d="M -22 14 Q 0 44 22 14 Z" fill={ink} stroke={ink} strokeWidth={5} strokeLinejoin="round" />;
				case 'sad':
				case 'cry':
				case 'worried':
					return <path d="M -15 30 Q 0 18 15 30" stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
				case 'shock':
					return <ellipse cx={0} cy={27} rx={10} ry={14} fill={ink} />;
				case 'bored':
				case 'sleepy':
					return <path d="M -13 25 L 13 25" stroke={ink} strokeWidth={6} strokeLinecap="round" />;
				case 'determined':
				case 'smug':
					return <path d="M -14 24 Q 4 31 17 19" stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
				case 'wink':
					return <path d="M -18 18 Q 0 36 18 18" stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
				case 'angry':
					return <path d="M -15 28 Q 0 20 15 28 L 15 30 Q 0 24 -15 30 Z" fill={ink} stroke={ink} strokeWidth={4} />;
				case 'confused':
					return <path d="M -14 26 Q -6 20 0 26 T 14 24" stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
				default:
					return <path d="M -14 22 Q 0 30 14 22" stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
			}
		})();

	const eye = (cx: number) =>
		closed ? (
			<path d={`M ${cx - 9} ${-4 + ly} Q ${cx} ${face === 'laugh' ? -13 : 2} ${cx + 9} ${-4 + ly}`} stroke={ink} strokeWidth={5} fill="none" strokeLinecap="round" />
		) : (
			<ellipse cx={cx + lx} cy={-4 + ly} rx={eyeRx} ry={eyeRy} fill={ink} />
		);

	return (
		<g>
			{eye(-21)}
			{face === 'wink' ? <path d={`M ${13 + lx} ${-4 + ly} Q ${21 + lx} ${-10 + ly} ${29 + lx} ${-4 + ly}`} stroke={ink} strokeWidth={5} fill="none" strokeLinecap="round" /> : eye(21)}
			{!blink && !closed && face !== 'bored' ? (
				<>
					<circle cx={-18 + lx} cy={-8 + ly} r={2.6} fill={P.white} />
					<circle cx={24 + lx} cy={-8 + ly} r={2.6} fill={P.white} />
				</>
			) : null}
			{face === 'bored' ? (
				<>
					<path d={`M ${-31 + lx} ${-6 + ly} L ${-11 + lx} ${-6 + ly}`} stroke={ink} strokeWidth={5} strokeLinecap="round" />
					<path d={`M ${11 + lx} ${-6 + ly} L ${31 + lx} ${-6 + ly}`} stroke={ink} strokeWidth={5} strokeLinecap="round" />
				</>
			) : null}
			{skinLook.glasses ? (
				<g fill="none" stroke={ink} strokeWidth={4}>
					<circle cx={-21} cy={-4} r={16} />
					<circle cx={21} cy={-4} r={16} />
					<path d="M -5 -6 Q 0 -10 5 -6 M -37 -8 L -56 -14 M 37 -8 L 56 -14" />
				</g>
			) : null}
			<path d={`M -32 ${-22 + bh} L -11 ${-22 + bh + bt}`} stroke={ink} strokeWidth={face === 'angry' ? 7 : 5} strokeLinecap="round" />
			<path d={`M 32 ${-22 + bh} L 11 ${-22 + bh + (face === 'confused' ? -bt : bt)}`} stroke={ink} strokeWidth={face === 'angry' ? 7 : 5} strokeLinecap="round" />
			{face === 'happy' || face === 'wink' || face === 'laugh' || skinLook.blush ? (
				<>
					<ellipse cx={-36} cy={14} rx={9} ry={5} fill={P.pink} opacity={0.6} />
					<ellipse cx={36} cy={14} rx={9} ry={5} fill={P.pink} opacity={0.6} />
				</>
			) : null}
			{face === 'cry' ? (
				<g fill={P.blue} opacity={0.85}>
					<path d={`M -24 8 q -5 ${10 + (frame % 20)} 0 ${14 + (frame % 20)} q 5 -4 0 -${14 + (frame % 20)} Z`} />
					<path d={`M 24 8 q -5 ${10 + ((frame + 10) % 20)} 0 ${14 + ((frame + 10) % 20)} q 5 -4 0 -${14 + ((frame + 10) % 20)} Z`} />
				</g>
			) : null}
			{face === 'sleepy' ? (
				<text x={46} y={-46} fontSize={26} fontWeight={800} fill={ink} opacity={0.7 + 0.3 * Math.sin(frame * 0.1)}>
					z
				</text>
			) : null}
			{skinLook.bindi ? <circle cx={0} cy={-28} r={4} fill={P.red} /> : null}
			{skinLook.beard === 'full' ? <path d="M -46 6 Q -44 56 0 62 Q 44 56 46 6 Q 30 40 0 40 Q -30 40 -46 6 Z" fill={skinLook.hairColor ?? P.hair} stroke={ink} strokeWidth={4} /> : null}
			{skinLook.beard === 'stubble' ? (
				<g fill={ink} opacity={0.35}>
					{Array.from({length: 18}).map((_, i) => (
						<circle key={i} cx={-30 + (i % 9) * 7.5} cy={36 + Math.floor(i / 9) * 8 + Math.sin(i) * 2} r={1.6} />
					))}
				</g>
			) : null}
			{skinLook.mustache ? <path d="M -20 15 Q -10 8 0 14 Q 10 8 20 15 Q 10 20 0 17 Q -10 20 -20 15 Z" fill={skinLook.hairColor ?? P.hair} stroke={ink} strokeWidth={3} /> : null}
			{mouthEl}
		</g>
	);
};
