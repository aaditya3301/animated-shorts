import React from 'react';
import {useCurrentFrame} from 'remotion';
import {C} from './theme';
import {EASE_IN_OUT, ramp} from './motion';

/**
 * A reusable stick-ish character drawn in SVG. Use inside <Stage>.
 *
 * Angles are in degrees: 0 = pointing straight down, 90 = pointing to screen-right,
 * -90 = screen-left, 180 = straight up. Elbow/knee angles are added to the upper limb.
 *
 *   <Character x={540} y={1150} keys={[
 *     {at: 0, pose: 'idle', face: 'bored'},
 *     {at: cue('phone'), pose: 'holdPhone', face: 'happy'},
 *   ]} hands={{r: <Phone />}} />
 */

export type Face = 'neutral' | 'happy' | 'sad' | 'shock' | 'bored' | 'determined' | 'wink';

type Pose = {
	l: [number, number];
	r: [number, number];
	ll: [number, number];
	rl: [number, number];
	lean: number;
	tilt: number;
	drop: number;
};

const base: Pose = {l: [-14, -8], r: [14, 8], ll: [-7, 2], rl: [7, -2], lean: 0, tilt: 0, drop: 0};

export const POSES = {
	idle: (f: number): Pose => ({
		...base,
		l: [-14 + Math.sin(f * 0.08) * 2, -8],
		r: [14 - Math.sin(f * 0.08) * 2, 8],
	}),
	slump: (): Pose => ({...base, l: [-4, 0], r: [4, 0], tilt: 14, drop: 10}),
	cheer: (f: number): Pose => ({
		...base,
		l: [-150 + Math.sin(f * 0.5) * 10, -25],
		r: [150 - Math.sin(f * 0.5) * 10, 25],
		ll: [-16, 0],
		rl: [16, 0],
	}),
	wave: (f: number): Pose => ({...base, r: [140, 25 + Math.sin(f * 0.45) * 28]}),
	point: (): Pose => ({...base, r: [95, -6], tilt: -4}),
	pointLeft: (): Pose => ({...base, l: [-95, 6], tilt: 4}),
	pointUp: (): Pose => ({...base, r: [160, 10], tilt: -6}),
	holdPhone: (): Pose => ({...base, r: [22, 122], tilt: 8}),
	type: (f: number): Pose => ({
		...base,
		l: [-32, 72 + Math.sin(f * 1.1) * 6],
		r: [32, -72 + Math.cos(f * 1.3) * 6],
		tilt: 6,
	}),
	push: (f: number): Pose => ({
		...base,
		l: [82, 8],
		r: [96, -6],
		lean: 16,
		ll: [-22 + Math.sin(f * 0.3) * 10, 12],
		rl: [20 - Math.sin(f * 0.3) * 10, -12],
	}),
	shrug: (): Pose => ({...base, l: [-55, -80], r: [55, 80], tilt: 6}),
	think: (): Pose => ({...base, r: [20, 150], tilt: -7}),
	walk: (f: number): Pose => ({
		...base,
		l: [-14 - Math.sin(f * 0.35) * 18, -10],
		r: [14 - Math.sin(f * 0.35) * 18, 10],
		ll: [Math.sin(f * 0.35) * 24, Math.max(0, -Math.sin(f * 0.35)) * 30],
		rl: [-Math.sin(f * 0.35) * 24, -Math.max(0, Math.sin(f * 0.35)) * 30],
	}),
} satisfies Record<string, (f: number) => Pose>;

export type PoseName = keyof typeof POSES;

export type Key = {at: number; pose?: PoseName; face?: Face; look?: [number, number]};

const BLEND = 7; // frames to blend between poses

const mixPose = (a: Pose, b: Pose, t: number): Pose => {
	const m = (x: number, y: number) => x + (y - x) * t;
	const m2 = (x: [number, number], y: [number, number]): [number, number] => [m(x[0], y[0]), m(x[1], y[1])];
	return {
		l: m2(a.l, b.l),
		r: m2(a.r, b.r),
		ll: m2(a.ll, b.ll),
		rl: m2(a.rl, b.rl),
		lean: m(a.lean, b.lean),
		tilt: m(a.tilt, b.tilt),
		drop: m(a.drop, b.drop),
	};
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
	const lk: [number, number] = [
		prevLook[0] + (look[0] - prevLook[0]) * lt,
		prevLook[1] + (look[1] - prevLook[1]) * lt,
	];
	return {p, face, look: lk};
};

const rad = (d: number) => (d * Math.PI) / 180;
const step = (o: [number, number], ang: number, len: number): [number, number] => [
	o[0] + Math.sin(rad(ang)) * len,
	o[1] + Math.cos(rad(ang)) * len,
];

const UPPER = 70;
const FORE = 64;
const THIGH = 78;
const SHIN = 78;
const TORSO = 128;
const HEAD_R = 60;

export const Character: React.FC<{
	x: number;
	y: number;
	scale?: number;
	facing?: 1 | -1;
	keys?: Key[];
	shirt?: string;
	hands?: {l?: React.ReactNode; r?: React.ReactNode};
	/** extra rotation of the whole body (deg), e.g. falling over */
	spin?: number;
	opacity?: number;
	seed?: number;
}> = ({x, y, scale = 1, facing = 1, keys = [{at: 0}], shirt = C.orange, hands, spin = 0, opacity = 1, seed = 0}) => {
	const frame = useCurrentFrame();
	const {p, face, look} = resolve(keys, frame);

	const breathe = Math.sin(frame * 0.1 + seed) * 2.5;
	const hip: [number, number] = [0, -(THIGH + SHIN) + 6];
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
			{/* ground shadow */}
			<ellipse cx={0} cy={4} rx={70} ry={12} fill={C.ink} opacity={0.12} />
			{/* legs */}
			{[ll, rl].map((g, i) => (
				<g key={i}>
					<path d={line([hip, g.k, g.f])} stroke={C.ink} strokeWidth={15} fill="none" strokeLinecap="round" strokeLinejoin="round" />
					<ellipse cx={g.f[0] + (i ? 10 : -10)} cy={g.f[1] - 2} rx={20} ry={11} fill={C.ink} />
				</g>
			))}
			{/* torso: an outlined capsule = the shirt */}
			<path d={line([hip, neck])} stroke={C.ink} strokeWidth={98} strokeLinecap="round" />
			<path d={line([hip, neck])} stroke={shirt} strokeWidth={84} strokeLinecap="round" />
			{/* arms */}
			{[la, ra].map((g, i) => (
				<g key={i}>
					<path d={line([shoulder, g.e, g.h])} stroke={C.ink} strokeWidth={14} fill="none" strokeLinecap="round" strokeLinejoin="round" />
					<circle cx={g.h[0]} cy={g.h[1]} r={11} fill={C.skin} stroke={C.ink} strokeWidth={6} />
				</g>
			))}
			{/* head */}
			<g transform={`translate(${headC[0]} ${headC[1]}) rotate(${p.tilt + wobbleTilt(frame, seed)})`}>
				<circle r={HEAD_R} fill={C.skin} stroke={C.ink} strokeWidth={8} />
				{/* hair */}
				<path
					d="M -58 -12 C -62 -62, 40 -80, 58 -18 C 40 -34, 20 -30, 6 -44 C -4 -28, -30 -30, -58 -12 Z"
					fill={C.hair}
					stroke={C.ink}
					strokeWidth={6}
					strokeLinejoin="round"
				/>
				<FaceParts face={face} look={look} frame={frame} seed={seed} />
			</g>
			{/* things held in hands, drawn on top */}
			{hands?.l ? <g transform={`translate(${la.h[0]} ${la.h[1]})`}>{hands.l}</g> : null}
			{hands?.r ? <g transform={`translate(${ra.h[0]} ${ra.h[1]})`}>{hands.r}</g> : null}
		</g>
	);
};

const wobbleTilt = (frame: number, seed: number) => Math.sin(frame * 0.07 + seed) * 2;

const FaceParts: React.FC<{face: Face; look: [number, number]; frame: number; seed: number}> = ({face, look, frame, seed}) => {
	const blink = (frame + seed * 13) % 96 < 3;
	const lx = look[0] * 7;
	const ly = look[1] * 5;
	const eyeRy = blink ? 1.5 : face === 'bored' ? 4 : face === 'shock' ? 12 : 9;
	const eyeRx = face === 'shock' ? 9 : 7.5;

	const brows: Record<Face, [number, number]> = {
		// [height offset, inner-end tilt]
		neutral: [0, 0],
		happy: [-3, -2],
		sad: [2, -9],
		shock: [-10, -3],
		bored: [4, 0],
		determined: [3, 9],
		wink: [-2, 0],
	};
	const [bh, bt] = brows[face];

	const mouth = (() => {
		switch (face) {
			case 'happy':
				return <path d="M -22 14 Q 0 44 22 14 Z" fill={C.ink} stroke={C.ink} strokeWidth={5} strokeLinejoin="round" />;
			case 'sad':
				return <path d="M -15 30 Q 0 18 15 30" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
			case 'shock':
				return <ellipse cx={0} cy={27} rx={10} ry={14} fill={C.ink} />;
			case 'bored':
				return <path d="M -13 25 L 13 25" stroke={C.ink} strokeWidth={6} strokeLinecap="round" />;
			case 'determined':
				return <path d="M -14 24 Q 4 31 17 19" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
			case 'wink':
				return <path d="M -18 18 Q 0 36 18 18" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
			default:
				return <path d="M -14 22 Q 0 30 14 22" stroke={C.ink} strokeWidth={6} fill="none" strokeLinecap="round" />;
		}
	})();

	return (
		<g>
			{/* eyes */}
			<ellipse cx={-21 + lx} cy={-4 + ly} rx={eyeRx} ry={eyeRy} fill={C.ink} />
			{face === 'wink' ? (
				<path d={`M ${13 + lx} ${-4 + ly} Q ${21 + lx} ${-10 + ly} ${29 + lx} ${-4 + ly}`} stroke={C.ink} strokeWidth={5} fill="none" strokeLinecap="round" />
			) : (
				<ellipse cx={21 + lx} cy={-4 + ly} rx={eyeRx} ry={eyeRy} fill={C.ink} />
			)}
			{!blink && face !== 'bored' ? (
				<>
					<circle cx={-18 + lx} cy={-8 + ly} r={2.6} fill={C.white} />
					<circle cx={24 + lx} cy={-8 + ly} r={2.6} fill={C.white} />
				</>
			) : null}
			{face === 'bored' ? (
				<>
					<path d={`M ${-31 + lx} ${-6 + ly} L ${-11 + lx} ${-6 + ly}`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
					<path d={`M ${11 + lx} ${-6 + ly} L ${31 + lx} ${-6 + ly}`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
				</>
			) : null}
			{/* brows */}
			<path d={`M -32 ${-22 + bh} L -11 ${-22 + bh + bt}`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
			<path d={`M 32 ${-22 + bh} L 11 ${-22 + bh + bt}`} stroke={C.ink} strokeWidth={5} strokeLinecap="round" />
			{/* cheeks */}
			{face === 'happy' || face === 'wink' ? (
				<>
					<ellipse cx={-36} cy={14} rx={9} ry={5} fill={C.pink} opacity={0.6} />
					<ellipse cx={36} cy={14} rx={9} ry={5} fill={C.pink} opacity={0.6} />
				</>
			) : null}
			{mouth}
		</g>
	);
};
