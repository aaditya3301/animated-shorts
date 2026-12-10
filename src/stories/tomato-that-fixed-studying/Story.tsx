import React from 'react';
import {AbsoluteFill, Easing, interpolate, useCurrentFrame} from 'remotion';
import {Camera} from '../../lib/Camera';
import {Character} from '../../lib/Character';
import {At, Ball, Books, Clock, Confetti, Cup, Desk, MessageIcon, PopIn, Sparkle, Stage, TimerRing, Weight} from '../../lib/props';
import {Chip, Title} from '../../lib/text';
import {Sfx, StoryShell} from '../../lib/Shell';
import {useScene} from '../../lib/timeline';
import {C, FONT} from '../../lib/theme';
import {EASE_IN_OUT, EASE_OUT, lerp, pop, ramp, shake, wobble} from '../../lib/motion';
import type {Timeline} from '../../lib/timeline';

const GROUND = 1180;

/** The star of the video: a kitchen timer shaped like a tomato. Centred on 0,0, ~220 px wide. */
const Tomato: React.FC<{hand?: number; face?: boolean}> = ({hand = 0, face = false}) => (
	<g>
		<ellipse cx={0} cy={6} rx={112} ry={98} fill={C.red} stroke={C.ink} strokeWidth={7} />
		<path d="M -70 -30 Q -60 -66 -26 -76" fill="none" stroke={C.white} strokeWidth={9} strokeLinecap="round" opacity={0.55} />
		<path
			d="M 0 -88 L -34 -66 L -66 -78 L -44 -52 L -78 -34 L -34 -38 L -18 -18 L 0 -46 L 18 -18 L 34 -38 L 78 -34 L 44 -52 L 66 -78 L 34 -66 Z"
			fill={C.green}
			stroke={C.ink}
			strokeWidth={6}
			strokeLinejoin="round"
			transform="translate(0 -6) scale(0.85)"
		/>
		<rect x={-7} y={-112} width={14} height={30} rx={6} fill={C.green} stroke={C.ink} strokeWidth={6} />
		<circle cx={0} cy={26} r={56} fill={C.white} stroke={C.ink} strokeWidth={6} />
		{Array.from({length: 12}).map((_, i) => (
			<rect key={i} x={-2} y={-54} width={4} height={i % 3 === 0 ? 12 : 7} fill={C.ink} transform={`translate(0 26) rotate(${i * 30})`} />
		))}
		<g transform={`translate(0 26) rotate(${hand})`}>
			<rect x={-4} y={-46} width={8} height={50} rx={4} fill={C.ink} />
			<circle r={7} fill={C.ink} />
		</g>
		{face ? null : null}
	</g>
);

const Check: React.FC<{size?: number}> = ({size = 1}) => (
	<g transform={`scale(${size})`}>
		<circle r={74} fill={C.green} stroke={C.ink} strokeWidth={8} />
		<path d="M -34 2 L -8 30 L 38 -26" fill="none" stroke={C.white} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
	</g>
);

const Cross: React.FC<{p: number}> = ({p}) => (
	<g>
		<path d="M -80 -80 L 80 80" stroke={C.red} strokeWidth={22} strokeLinecap="round" strokeDasharray="230" strokeDashoffset={230 * (1 - Math.min(1, p * 2))} />
		<path d="M 80 -80 L -80 80" stroke={C.red} strokeWidth={22} strokeLinecap="round" strokeDasharray="230" strokeDashoffset={230 * (1 - Math.max(0, Math.min(1, p * 2 - 1)))} />
	</g>
);

const clampI = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// ------------------------------------------------------------------ 1. hook

const Hook: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const tAt = cue('tomato');
	const sAt = cue('studying');
	const stamp = frame >= tAt ? pop(frame, tAt, fps, 7) : 0;
	const tScale = 1.55 * (frame >= tAt ? 1 + (1 - Math.min(1, stamp)) * -0.2 + Math.max(0, stamp - 1) * 0.5 : 1);
	const bounce = frame >= sAt ? -Math.abs(Math.sin((frame - sAt) * 0.35)) * 60 * Math.exp(-(frame - sAt) / 18) : 0;
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: tAt - 3, zoom: 1.22, x: 540, y: 700, dur: 14}, {at: cue('forever'), zoom: 1, dur: 16}]} kicks={[tAt, sAt]}>
				<Stage>
					<At x={540} y={1010}>
						<Desk w={760} />
					</At>
					<At x={540 + wobble(frame, 4, 0.5)} y={820} scale={tScale} rot={wobble(frame, 4, 0.4)}>
						<Tomato hand={frame * 3} />
					</At>
					<At x={800} y={990 + bounce} rot={-6}>
						<Books count={2} />
					</At>
					<Character
						x={230}
						y={GROUND}
						scale={1.05}
						keys={[
							{at: 0, pose: 'idle', face: 'confused', look: [1, -0.3]},
							{at: tAt, pose: 'idle', face: 'shock', look: [1, -0.3]},
							{at: cue('fixed'), pose: 'pointUp', face: 'wink', look: [1, -0.2]},
							{at: cue('Seriously'), pose: 'shrug', face: 'smug'},
						]}
					/>
					<PopIn at={cue('forever')} x={300} y={600}>
						<Sparkle size={44} />
					</PopIn>
					<PopIn at={cue('forever') + 5} x={800} y={640}>
						<Sparkle size={34} color={C.teal} />
					</PopIn>
				</Stage>
			</Camera>
			<Sfx name="pop" at={2} volume={0.4} />
			<Sfx name="stamp" at={tAt} volume={0.7} />
			<Sfx name="boing" at={sAt} volume={0.5} />
			<Sfx name="success" at={cue('forever')} volume={0.35} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 2. setup

const Setup: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const clockAt = cue('ten') - 3;
	const xAt = cue('minutes') + 2;
	const crossP = ramp(frame, xAt, xAt + 12);
	const distract = [
		{el: <Ball r={46} />, x: 140, y: 560, ph: 0, at: cue('student')},
		{el: <MessageIcon />, x: 880, y: 640, ph: 2, at: cue('named')},
		{el: <Cup />, x: 800, y: 900, ph: 4, at: cue('Francesco')},
		{el: <Sparkle size={40} color={C.pink} />, x: 190, y: 860, ph: 1, at: cue('Cirillo')},
	];
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('focus') - 3, zoom: 1.15, x: 420, y: 760, dur: 14}, {at: cue('ten') - 10, zoom: 1, dur: 10}]}>
				<Chip text="ITALY, LATE 1980s" at={cue('Italy')} x={540} y={250} bg={C.yellow} color={C.ink} size={58} rot={-2} />
				<Stage>
					<At x={430} y={1030}>
						<Desk w={520} />
					</At>
					<At x={560} y={1000} rot={-8}>
						<Books count={3} />
					</At>
					{distract.map((d, i) => (
						<PopIn key={i} at={d.at} x={d.x + wobble(frame, 14, 0.12, d.ph)} y={d.y + wobble(frame, 20, 0.1, d.ph + 1)}>
							{d.el}
						</PopIn>
					))}
					<Character
						x={380}
						y={GROUND}
						scale={1.2}
						keys={[
							{at: 0, pose: 'idle', face: 'neutral'},
							{at: cue('student'), pose: 'idle', face: 'bored', look: [1, -0.5]},
							{at: cue('couldn\'t'), pose: 'slump', face: 'sleepy', look: [-1, -0.8]},
							{at: cue('ten'), pose: 'facepalm', face: 'worried'},
						]}
					/>
					{/* wobbly thought squiggles */}
					{frame >= cue('couldn\'t') ? (
						<g transform="translate(380 700)" opacity={ramp(frame, cue('couldn\'t'), cue('couldn\'t') + 6)}>
							{[0, 1, 2].map((i) => (
								<path
									key={i}
									d={`M ${-60 + i * 60} -10 q 20 -30 0 -50 q -20 -20 10 -40`}
									fill="none"
									stroke={C.ink}
									strokeWidth={7}
									strokeLinecap="round"
									transform={`translate(0 ${wobble(frame, 8, 0.3, i * 2)})`}
								/>
							))}
						</g>
					) : null}
					{frame >= clockAt ? (
						<At x={770} y={470} scale={pop(frame, clockAt, fps) * 1.2}>
							<Clock hours={10 / 60 + frame * 0.004} />
							<text y={185} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={70} fill={C.ink}>
								10:00
							</text>
							<g transform="scale(0.95)">
								<Cross p={crossP} />
							</g>
						</At>
					) : null}
				</Stage>
			</Camera>
			<Sfx name="pop" at={cue('Italy')} volume={0.4} />
			<Sfx name="pop" at={cue('student')} volume={0.3} />
			<Sfx name="ding" at={clockAt} volume={0.45} />
			<Sfx name="thud" at={xAt} volume={0.7} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 3. bet

const Fist: React.FC<{dir: 1 | -1}> = ({dir}) => (
	<g transform={`scale(${dir} 1)`}>
		<rect x={-200} y={-34} width={150} height={68} rx={30} fill={C.pink} stroke={C.ink} strokeWidth={7} />
		<rect x={-70} y={-48} width={110} height={96} rx={34} fill={C.skin} stroke={C.ink} strokeWidth={7} />
		<path d="M 0 -46 V 46 M -18 -46 V 46" stroke={C.ink} strokeWidth={5} opacity={0.5} />
	</g>
);

const Bet: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const meet = cue('himself') - 6;
	const slide = ramp(frame, cue('bet') - 6, meet, EASE_OUT);
	const gone = ramp(frame, cue('just') - 3, cue('just') + 8);
	const tomAt = cue('tomato');
	const drop = interpolate(frame, [tomAt - 10, tomAt + 6], [0, 1], {...clampI, easing: Easing.in(Easing.quad)});
	const bounceY = frame >= tomAt + 6 ? -Math.abs(Math.sin((frame - tomAt - 6) * 0.3)) * 36 * Math.exp(-(frame - tomAt - 6) / 12) : 0;
	const shelfIn = ramp(frame, tomAt - 22, tomAt - 6, EASE_OUT);
	const bump = shake(frame, meet, 12, 10);
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: tomAt - 3, zoom: 1.18, x: 760, y: 860, dur: 12}, {at: tomAt + 16, zoom: 1, dur: 10}]} kicks={[meet, tomAt + 6]}>
				<Stage>
					<g transform={`translate(${bump.x} ${bump.y})`} opacity={1 - gone} >
						<g transform={`translate(${lerp(-200, 400, slide)} 520)`}>
							<Fist dir={1} />
						</g>
						<g transform={`translate(${lerp(1280, 680, slide)} 520)`}>
							<Fist dir={-1} />
						</g>
					</g>
					{frame >= meet ? (
						<PopIn at={meet} x={540} y={430}>
							<Sparkle size={50} />
						</PopIn>
					) : null}
					<g transform={`translate(${lerp(1200, 560, shelfIn)} 0)`}>
						<rect x={0} y={900} width={420} height={26} rx={8} fill="#C98A4B" stroke={C.ink} strokeWidth={7} />
						<path d="M 40 926 L 40 990 M 380 926 L 380 990" stroke={C.ink} strokeWidth={9} />
						{frame >= tomAt - 10 ? (
							<At x={210} y={lerp(-200, 900 - 104 * 0.95, drop) + bounceY} scale={0.95}>
								<Tomato hand={frame * 4} />
							</At>
						) : null}
					</g>
					<Character
						x={250}
						y={GROUND}
						scale={1.2}
						keys={[
							{at: 0, pose: 'crossArms', face: 'determined', look: [0.5, -0.3]},
							{at: cue('just'), pose: 'point', face: 'determined', look: [1, -0.2]},
							{at: cue('But'), pose: 'idle', face: 'confused', look: [1, 0.1]},
							{at: tomAt, pose: 'cheer', face: 'shock', look: [1, 0.2]},
						]}
					/>
					{frame >= cue('just') ? (
						<At x={620} y={560} scale={pop(frame, cue('just'), fps)}>
							<rect x={-170} y={-90} width={340} height={180} rx={50} fill={C.white} stroke={C.ink} strokeWidth={8} />
							<text y={30} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={92} fill={C.orange}>
								10 MIN
							</text>
						</At>
					) : null}
				</Stage>
			</Camera>
			<Sfx name="whoosh" at={cue('bet') - 6} volume={0.4} />
			<Sfx name="thud" at={meet} volume={0.6} />
			<Sfx name="pop" at={cue('just')} volume={0.45} />
			<Sfx name="whoosh" at={tomAt - 22} volume={0.35} />
			<Sfx name="boing" at={tomAt + 6} volume={0.6} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 4. tick

const Tick: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, len, fps} = useScene();
	const wound = cue('wound');
	const windP = ramp(frame, wound, cue('up') + 8, EASE_IN_OUT);
	const ticks = [cue('Tick', 0), cue('Tick', 1), cue('Tick', 2)];
	const sh = ticks.map((t) => shake(frame, t, 16, 10));
	const sx = sh.reduce((a, s) => a + s.x, 0);
	const sy = sh.reduce((a, s) => a + s.y, 0);
	const made = cue('made');
	const hand = windP * 330 + (frame > ticks[0] ? (frame - ticks[0]) * 1.2 : 0);
	const tickPos = [
		{x: 230, y: 480, rot: -10},
		{x: 850, y: 420, rot: 8},
		{x: 250, y: 760, rot: 6},
	];
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('deadline') - 3, zoom: 1.08, x: 540, y: 700, dur: 16}]} kicks={ticks}>
				<Stage>
					<At x={540 + sx} y={620 + sy} scale={1.45 * pop(frame, 0, fps, 12)} rot={sx * 0.6}>
						<Tomato hand={hand} />
					</At>
					<At x={540} y={1000} scale={1}>
						<TimerRing progress={ramp(frame, cue('ticking'), made, EASE_IN_OUT)} label="10:00" r={150} color={C.red} />
					</At>
					{frame >= made ? (
						<PopIn at={made} x={770} y={900}>
							<Check size={1.4} />
						</PopIn>
					) : null}
					<Confetti at={made} x={540} y={900} count={50} />
				</Stage>
				{tickPos.map((p, i) => (
					<Chip key={i} text="TICK" at={ticks[i]} x={p.x} y={p.y} bg={C.yellow} color={C.ink} size={62} rot={p.rot} />
				))}
				<Chip text="DEADLINE!" at={cue('deadline')} x={820} y={250} bg={C.red} color={C.white} size={60} rot={4} />
			</Camera>
			<Sfx name="swoosh" at={wound} volume={0.4} />
			{ticks.map((t, i) => (
				<Sfx key={i} name="tick" at={t} volume={0.6} />
			))}
			<Sfx name="riser" at={cue('The')} volume={0.3} />
			<Sfx name="success" at={made} volume={0.6} />
			<Sfx name="pop" at={Math.min(len - 2, cue('deadline'))} volume={0.35} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 5. extend

const Extend: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, fps} = useScene();
	const t25 = cue('twenty-five');
	const t5 = cue('five');
	const off = cue('off');
	const segs = [
		{w: 300, a: t25, b: cueEnd('on'), color: C.red, label: '25'},
		{w: 60, a: t5, b: cueEnd('five') + 2, color: C.green, label: ''},
		{w: 300, a: off, b: off + 12, color: C.red, label: ''},
		{w: 60, a: off + 12, b: off + 20, color: C.green, label: ''},
	];
	let x0 = 150;
	const placed = segs.map((s) => {
		const x = x0;
		x0 += s.w + 12;
		return {...s, x};
	});
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: t25 - 3, zoom: 1.15, x: 540, y: 760, dur: 16}]}>
				<Chip text="10 MIN = EASY" at={cue('Ten')} x={540} y={260} bg={C.white} color={C.ink} size={60} rot={-2} />
				<Chip text="KEEP GOING" at={cue('kept')} x={540} y={400} bg={C.yellow} color={C.ink} size={52} rot={2} />
				{frame >= t25 - 3 ? (
					<div
						style={{
							position: 'absolute',
							left: 70,
							top: 520,
							width: 440,
							height: 230,
							background: C.red,
							border: `8px solid ${C.ink}`,
							borderRadius: 34,
							boxShadow: `0 10px 0 ${C.ink}`,
							fontFamily: FONT,
							fontWeight: 800,
							color: C.white,
							textAlign: 'center',
							scale: String(pop(frame, t25 - 3, fps)),
							rotate: '-3deg',
						}}
					>
						<div style={{fontSize: 150, lineHeight: 1.05}}>25</div>
						<div style={{fontSize: 56, letterSpacing: 6, marginTop: -8}}>ON</div>
					</div>
				) : null}
				{frame >= t5 - 3 ? (
					<div
						style={{
							position: 'absolute',
							left: 560,
							top: 520,
							width: 400,
							height: 230,
							background: C.green,
							border: `8px solid ${C.ink}`,
							borderRadius: 34,
							boxShadow: `0 10px 0 ${C.ink}`,
							fontFamily: FONT,
							fontWeight: 800,
							color: C.white,
							textAlign: 'center',
							scale: String(pop(frame, t5 - 3, fps)),
							rotate: '3deg',
						}}
					>
						<div style={{fontSize: 150, lineHeight: 1.05}}>5</div>
						<div style={{fontSize: 56, letterSpacing: 6, marginTop: -8}}>OFF</div>
					</div>
				) : null}
				{placed.map((s, i) => (
					<div key={i} style={{position: 'absolute', left: s.x, top: 900, width: s.w, height: 110, border: `7px solid ${C.ink}`, borderRadius: 20, background: C.white, overflow: 'hidden'}}>
						<div style={{width: `${ramp(frame, s.a, s.b) * 100}%`, height: '100%', background: s.color}} />
					</div>
				))}
				<Stage>
					<At x={540} y={1110} scale={0.5 * pop(frame, t25, fps)}>
						<Tomato hand={frame * 6} />
					</At>
				</Stage>
			</Camera>
			<Sfx name="pop" at={cue('Ten')} volume={0.4} />
			<Sfx name="pop" at={cue('kept')} volume={0.4} />
			<Sfx name="ding" at={t25} volume={0.5} />
			<Sfx name="ding" at={t5} volume={0.5} />
			<Sfx name="tick" at={off + 12} volume={0.5} />
			<Sfx name="success" at={off + 20} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 6. ravi + meera

const RaviMeera: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const laugh = cue('Meera');
	const tried = cue('tried');
	const meeraX = lerp(1250, 860, ramp(frame, laugh - 14, laugh + 6, EASE_OUT));
	const own = frame >= tried;
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: cue('exams') - 3, zoom: 1.12, x: 450, y: 800, dur: 12}, {at: laugh - 14, zoom: 1, dur: 10}, {at: tried - 3, zoom: 1.1, x: 650, y: 800, dur: 12}]}>
				<Chip text="EXAM WEEK" at={cue('exams')} x={450} y={300} bg={C.yellow} color={C.ink} size={58} rot={-3} />
				<Stage>
					<At x={470} y={1030}>
						<Desk w={440} />
					</At>
					<At x={560} y={934} rot={-4}>
						<Books count={2} />
					</At>
					<At x={380} y={1010 - 6} rot={4}>
						<g>
							<rect x={-30} y={-6} width={60} height={12} rx={6} fill={C.ink} />
							<rect x={-26} y={-14} width={52} height={14} rx={6} fill={C.blue} stroke={C.ink} strokeWidth={4} />
						</g>
					</At>
					<At x={470 + wobble(frame, 2, 0.8)} y={1010 - 84 * 0.8} scale={0.8 * pop(frame, cue('copies') - 2, fps)} rot={wobble(frame, 3, 0.7)}>
						<Tomato hand={frame * 4} />
					</At>
					<Character
						x={230}
						y={GROUND}
						scale={1.15}
						keys={[
							{at: 0, pose: 'type', face: 'determined', look: [1, 0.3]},
							{at: laugh, pose: 'idle', face: 'neutral', look: [1, 0]},
							{at: tried, pose: 'type', face: 'determined', look: [1, 0.3]},
						]}
					/>
					<Character
						x={meeraX}
						y={GROUND}
						scale={1.15}
						facing={-1}
						preset="meera"
						keys={[
							{at: 0, pose: 'walk', face: 'laugh'},
							{at: laugh + 6, pose: 'idle', face: 'laugh'},
							{at: cue('Until'), pose: 'crossArms', face: 'confused'},
							{at: tried, pose: 'cheer', face: 'happy'},
						]}
					/>
					{own ? (
						<PopIn at={tried} x={800} y={330}>
							<g transform="scale(0.65)">
								<Tomato hand={frame * 5} />
							</g>
						</PopIn>
					) : null}
					{own ? (
						<PopIn at={tried + 6} x={940} y={520}>
							<Sparkle size={36} />
						</PopIn>
					) : null}
				</Stage>
				{frame >= laugh && frame < tried ? <Chip text="HAHA!" at={laugh + 4} x={780} y={520} bg={C.white} color={C.ink} size={64} rot={5} /> : null}
				{own ? <Chip text="...OK, WOW" at={tried + 4} x={780} y={470} bg={C.green} color={C.white} size={56} rot={-3} /> : null}
			</Camera>
			<Sfx name="pop" at={cue('exams')} volume={0.4} />
			<Sfx name="whoosh" at={laugh - 14} volume={0.35} />
			<Sfx name="boing" at={laugh + 4} volume={0.5} />
			<Sfx name="ding" at={tried} volume={0.5} />
			<Sfx name="success" at={tried + 6} volume={0.4} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 7. name

const Name: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, fps} = useScene();
	const word = 'POMODORO';
	const a = cue('Pomodoro');
	const n = Math.round(interpolate(frame, [a, cueEnd('Pomodoro')], [0, word.length], clampI));
	const flipAt = cue('tomato');
	const flip = ramp(frame, flipAt - 2, flipAt + 10, EASE_OUT);
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: flipAt - 3, zoom: 1.1, x: 540, y: 880, dur: 14}]} kicks={[flipAt + 6]}>
				{frame >= cue('Italian') - 3 ? (
					<div style={{position: 'absolute', left: 540, top: 270, translate: '-50% -50%', scale: String(pop(frame, cue('Italian') - 3, fps)), display: 'flex', border: `8px solid ${C.ink}`, borderRadius: 14, overflow: 'hidden', boxShadow: `0 8px 0 ${C.ink}`}}>
						{[C.green, C.white, C.red].map((c, i) => (
							<div key={i} style={{width: 90, height: 130, background: c}} />
						))}
					</div>
				) : null}
				<div
					style={{
						position: 'absolute',
						left: 0,
						width: 1080,
						top: 520,
						textAlign: 'center',
						fontFamily: FONT,
						fontWeight: 800,
						fontSize: 150,
						color: C.ink,
						letterSpacing: 4,
						translate: `0 ${wobble(frame, 4, 0.2)}px`,
					}}
				>
					{word.slice(0, n)}
					{n < word.length ? <span style={{opacity: Math.floor(frame / 6) % 2}}>|</span> : null}
				</div>
				{frame >= cue('That\'s') - 2 ? (
					<div style={{position: 'absolute', left: 540, top: 790, translate: '-50% -50%', fontFamily: FONT, fontWeight: 800, fontSize: 70, color: C.inkSoft, opacity: ramp(frame, cue('That\'s') - 2, cue('That\'s') + 5)}}>
						= ITALIAN FOR...
					</div>
				) : null}
				{frame >= flipAt ? (
					<div
						style={{
							position: 'absolute',
							left: 540,
							top: 790,
							translate: '-50% -50%',
							scale: `${flip} 1`,
							fontFamily: FONT,
							fontWeight: 800,
							fontSize: 130,
							color: C.white,
							background: C.red,
							border: `8px solid ${C.ink}`,
							borderRadius: 40,
							padding: '6px 50px 0',
							boxShadow: `0 10px 0 ${C.ink}`,
							whiteSpace: 'nowrap',
						}}
					>
						TOMATO
					</div>
				) : null}
				<Stage>
					<At x={540} y={1090} scale={1.1 * pop(frame, flipAt, fps, 9)} rot={wobble(frame, 4, 0.3)}>
						<Tomato hand={frame * 4} />
					</At>
					<Confetti at={flipAt + 4} x={540} y={900} count={40} />
				</Stage>
			</Camera>
			<Sfx name="key" at={a} volume={0.3} />
			<Sfx name="key" at={a + 5} volume={0.3} />
			<Sfx name="key" at={a + 10} volume={0.3} />
			<Sfx name="pop" at={cue('Italian') - 3} volume={0.4} />
			<Sfx name="stamp" at={flipAt} volume={0.7} />
			<Sfx name="success" at={flipAt + 4} volume={0.4} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 8. why

const Why: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, len, fps} = useScene();
	const small = cue('small');
	const shrink = ramp(frame, small - 2, small + 14, EASE_IN_OUT);
	const flickAt = cue('begin');
	const fly = ramp(frame, flickAt, flickAt + 20, Easing.in(Easing.quad));
	const barA = flickAt;
	const progress = frame < small ? 0.02 : ramp(frame, barA, Math.min(len - 6, cueEnd('begin') - 8));
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: small - 3, zoom: 1.15, x: 640, y: 850, dur: 12}, {at: flickAt - 6, zoom: 1.0, dur: 10}]} kicks={[cue('hard')]}>
				<Title text="STARTING = HARD" at={cue('starting')} y={190} size={100} accent={['hard']} />
				<div style={{position: 'absolute', left: 140, top: 450, width: 800, fontFamily: FONT, opacity: ramp(frame, cue('hard'), cue('hard') + 6)}}>
					<div style={{fontSize: 44, fontWeight: 800, color: C.ink, letterSpacing: 2}}>PROGRESS</div>
					<div style={{height: 56, border: `7px solid ${C.ink}`, borderRadius: 30, background: C.white, overflow: 'hidden', marginTop: 8}}>
						<div style={{width: `${progress * 100}%`, height: '100%', background: progress > 0.6 ? C.green : C.orange}} />
					</div>
				</div>
				<Stage>
					<At x={lerp(690, 1150, fly)} y={1150 - 95 * lerp(1.3, 0.38, shrink) - 250 * fly + 500 * fly * fly} scale={lerp(1.3, 0.38, shrink)} rot={fly * 540}>
						{shrink < 0.5 ? <Weight label="START" size={1} /> : <Weight label="" size={1} color={C.teal} />}
					</At>
					{frame >= small + 6 ? (
						<g opacity={1 - fly}>
							<PopIn at={small + 6} x={690} y={GROUND - 20}>
								<rect x={-110} y={-40} width={220} height={80} rx={40} fill={C.white} stroke={C.ink} strokeWidth={7} />
								<text y={20} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={52} fill={C.ink}>
									10 MIN
								</text>
							</PopIn>
						</g>
					) : null}
					<Character
						x={300}
						y={GROUND}
						scale={1.25}
						keys={[
							{at: 0, pose: 'push', face: 'worried'},
							{at: cue('hard'), pose: 'slump', face: 'sad', look: [1, 0.3]},
							{at: small, pose: 'idle', face: 'happy', look: [1, 0.5]},
							{at: flickAt - 3, pose: 'point', face: 'determined', look: [1, 0.3]},
							{at: flickAt + 8, pose: 'cheer', face: 'happy'},
						]}
					/>
					{frame >= flickAt + 14 ? <Confetti at={flickAt + 14} x={540} y={600} count={45} /> : null}
				</Stage>
			</Camera>
			<Sfx name="thud" at={cue('hard')} volume={0.6} />
			<Sfx name="whoosh" at={small - 2} volume={0.4} />
			<Sfx name="pop" at={small + 8} volume={0.45} />
			<Sfx name="whoosh" at={flickAt} volume={0.45} />
			<Sfx name="success" at={flickAt + 14} volume={0.5} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 9. CTA

const Cta: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const t = cue('tomato');
	const wob = frame >= t ? Math.sin((frame - t) * 0.6) * 10 * Math.exp(-(frame - t) / 28) : 0;
	return (
		<AbsoluteFill>
			<Camera keys={[{at: 0, zoom: 1}, {at: t - 3, zoom: 1.12, x: 540, y: 720, dur: 14}]} kicks={[t]}>
				{frame >= cue('Save') - 2 ? (
					<div
						style={{
							position: 'absolute',
							left: 540,
							top: 300,
							translate: '-50% -50%',
							scale: String(pop(frame, cue('Save') - 2, fps) * (1 + Math.sin(frame * 0.2) * 0.02)),
							fontFamily: FONT,
							fontWeight: 800,
							fontSize: 72,
							color: C.white,
							background: C.red,
							border: `8px solid ${C.ink}`,
							borderRadius: 40,
							padding: '14px 40px 4px',
							boxShadow: `0 10px 0 ${C.ink}`,
							whiteSpace: 'nowrap',
							textAlign: 'center',
							lineHeight: 1.1,
						}}
					>
						SAVE FOR
						<br />
						EXAM WEEK
					</div>
				) : null}
				<Stage>
					<At x={540} y={760} scale={1.1 * pop(frame, 0, fps, 12)} rot={wob}>
						<Tomato hand={frame * 5} />
					</At>
					<Character
						x={250}
						y={GROUND}
						scale={1.15}
						keys={[
							{at: 0, pose: 'cheer', face: 'happy'},
							{at: cue('exam'), pose: 'point', face: 'wink', look: [1, -0.4]},
						]}
					/>
					<Character
						x={830}
						y={GROUND}
						scale={1.15}
						facing={-1}
						preset="meera"
						keys={[
							{at: 0, pose: 'wave', face: 'happy'},
							{at: cue('Yes'), pose: 'pointLeft', face: 'smug', look: [-1, -0.4]},
						]}
					/>
					<Confetti at={t} x={540} y={600} count={60} />
				</Stage>
			</Camera>
			<Sfx name="pop" at={cue('Save') - 2} volume={0.45} />
			<Sfx name="stamp" at={t} volume={0.6} />
			<Sfx name="success" at={t + 3} volume={0.5} />
		</AbsoluteFill>
	);
};

export const scenes = {
	hook: Hook,
	setup: Setup,
	bet: Bet,
	tick: Tick,
	extend: Extend,
	ravi: RaviMeera,
	name: Name,
	why: Why,
	cta: Cta,
};

export const Story: React.FC<{timeline: Timeline; music?: string}> = ({timeline, music}) => (
	<StoryShell timeline={timeline} scenes={scenes} music={music} musicVolume={0.09} />
);
