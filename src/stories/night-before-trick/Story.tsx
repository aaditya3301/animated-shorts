import React from 'react';
import {AbsoluteFill, interpolate, random, useCurrentFrame} from 'remotion';
import {Character} from '../../lib/Character';
import {At, Clock, Confetti, Phone, PopIn, Sparkle, Stage, TimerRing} from '../../lib/props';
import {Chip, Counter, Stamp, Title} from '../../lib/text';
import {Sfx, StoryShell} from '../../lib/Shell';
import {useScene} from '../../lib/timeline';
import {C, FONT} from '../../lib/theme';
import {EASE_IN_OUT, EASE_OUT, lerp, pop, ramp, shake, wobble} from '../../lib/motion';
import type {Timeline} from '../../lib/timeline';

const GROUND = 1180;
const BOOK_COLORS = [C.orange, C.teal, C.pink, C.yellow, C.blue, C.green];
const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Tomato-shaped kitchen timer, centred on its base. */
const Tomato: React.FC<{label?: string; ring?: number; size?: number}> = ({label, ring = 0, size = 1}) => (
	<g transform={`scale(${size})`}>
		<ellipse cx={0} cy={-62} rx={92} ry={78} fill={C.red} stroke={C.ink} strokeWidth={7} />
		<path d="M -34 -128 L -10 -108 L 0 -136 L 12 -108 L 36 -128 L 22 -100 L -22 -100 Z" fill={C.green} stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
		<circle cx={0} cy={-62} r={42} fill={C.white} stroke={C.ink} strokeWidth={6} />
		{label ? (
			<text y={-48} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={label.length > 3 ? 34 : 44} fill={C.ink}>
				{label}
			</text>
		) : (
			<g transform={`rotate(${ring})`}>
				<path d="M 0 0 L 0 -30" stroke={C.ink} strokeWidth={6} strokeLinecap="round" transform="translate(0 -62)" />
			</g>
		)}
		<ellipse cx={-48} cy={-86} rx={14} ry={8} fill={C.white} opacity={0.5} transform="rotate(-30 -48 -86)" />
	</g>
);

/** A stack of books. `count` may be fractional. */
const BookTower: React.FC<{x: number; baseY: number; count: number; sway?: number; fall?: number}> = ({x, baseY, count, sway = 0, fall = 0}) => {
	const frame = useCurrentFrame();
	const n = Math.ceil(count);
	const spacing = 40;
	return (
		<g>
			{Array.from({length: n}).map((_, i) => {
				const grow = Math.min(1, count - i);
				const w = 210 - (i % 3) * 22;
				const dx = (random(`bx${i}`) - 0.5) * 36 + Math.sin(frame * 0.12) * sway * i * 0.8;
				return (
					<g key={i} transform={`translate(${x + dx} ${baseY - 28 - i * spacing}) scale(${Math.max(0, grow)})`} opacity={1 - fall}>
						<rect x={-w / 2} y={-26} width={w} height={52} rx={8} fill={BOOK_COLORS[i % BOOK_COLORS.length]} stroke={C.ink} strokeWidth={7} />
						<rect x={-w / 2 + 18} y={-8} width={w * 0.4} height={14} rx={6} fill={C.white} opacity={0.7} />
					</g>
				);
			})}
		</g>
	);
};

/** Simple desk: top slab + legs + drawer. */
const Desk: React.FC<{x: number; drawer?: number}> = ({x, drawer = 0}) => (
	<g transform={`translate(${x} ${GROUND})`}>
		<rect x={-250} y={-260} width={500} height={34} rx={10} fill="#E0A96D" stroke={C.ink} strokeWidth={7} />
		<rect x={-230} y={-226} width={26} height={226} fill="#C98A4B" stroke={C.ink} strokeWidth={7} />
		<rect x={204} y={-226} width={26} height={226} fill="#C98A4B" stroke={C.ink} strokeWidth={7} />
		<rect x={30 - drawer * 70} y={-222} width={170} height={74} rx={8} fill="#D39A5C" stroke={C.ink} strokeWidth={7} />
		<rect x={95 - drawer * 70} y={-196} width={40} height={14} rx={7} fill={C.ink} />
	</g>
);

const DESK_TOP = GROUND - 260;

// ------------------------------------------------------------------ 1. hook

const Hook: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const towerN = interpolate(frame, [cue('had'), cue('chapters')], [0, 12], clamp);
	const calAt = cue('night');
	const flip = pop(frame, calAt, fps, 12);
	return (
		<AbsoluteFill>
			<Stage>
				{frame >= calAt ? (
					<g transform={`translate(800 ${lerp(-150, 270, flip)}) rotate(5)`}>
						<rect x={-150} y={-110} width={300} height={220} rx={20} fill={C.white} stroke={C.ink} strokeWidth={8} />
						<rect x={-150} y={-110} width={300} height={66} rx={20} fill={C.red} stroke={C.ink} strokeWidth={8} />
						<text y={-60} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={42} fill={C.white}>EXAM</text>
						<text y={50} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={58} fill={C.ink}>TOMORROW</text>
					</g>
				) : null}
				<Desk x={700} />
				<g transform="translate(0 0)">
					<BookTower x={780} baseY={DESK_TOP} count={towerN} sway={frame > cue('left') ? 0.9 : 0.3} />
				</g>
				<Character
					x={300}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'neutral', look: [0.8, -0.3]},
						{at: cue('night'), pose: 'slump', face: 'sad', look: [0.8, -0.6]},
						{at: cue('zero'), pose: 'shrug', face: 'shock'},
					]}
				/>
			</Stage>
			<Chip text="12 CHAPTERS" at={cue('12')} x={300} y={260} bg={C.yellow} color={C.ink} size={58} rot={-3} />
			{frame >= cue('zero') - 2 ? <Stamp text="READ: 0" at={cue('zero')} x={360} y={520} size={100} /> : null}
			<Sfx name="tick" at={cue('had')} volume={0.4} />
			<Sfx name="thud" at={cue('chapters')} volume={0.5} />
			<Sfx name="whoosh" at={calAt - 2} volume={0.4} />
			<Sfx name="stamp" at={cue('zero')} volume={0.7} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 2. stuck

const Stuck: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const buzz = Math.floor(frame / 6) % 2 ? 6 : -6;
	const glance = Math.floor(frame / 24) % 2;
	const pageAt = cue('One');
	return (
		<AbsoluteFill>
			<Stage>
				<PopIn at={2} x={900} y={430} scale={1.1}>
					<Clock hours={frame * 0.22} />
				</PopIn>
				<Desk x={620} />
				{/* huge book */}
				<g transform={`translate(560 ${DESK_TOP})`}>
					<path d="M -150 0 L -150 -50 L 0 -30 L 150 -50 L 150 0 Z" fill={C.white} stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
					<path d="M 0 -30 L 0 0" stroke={C.ink} strokeWidth={6} />
				</g>
				<At x={760 + buzz} y={DESK_TOP - 90} rot={buzz * 1.2} scale={pop(frame, cue('phone') - 6, fps)}>
					<Phone scroll={frame * 0.2} size={1.1} />
				</At>
				<Character
					x={260}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'bored', look: [0.4, 0.4]},
						{at: cue('phone'), pose: 'idle', face: 'bored', look: [glance ? 1 : -0.2, 0.6]},
						{at: pageAt, pose: 'slump', face: 'sad', look: [0.7, 0.5]},
					]}
				/>
			</Stage>
			<Title text="1 HOUR..." at={cue('hour') - 2} y={190} size={110} accent={['hour']} />
			{frame >= pageAt ? (
				<div style={{position: 'absolute', left: 520, top: 560, translate: '-50% -50%', fontFamily: FONT, fontWeight: 800, fontSize: 64, color: C.ink, scale: String(pop(frame, pageAt, fps))}}>
					<span style={{background: C.white, border: `7px solid ${C.ink}`, borderRadius: 24, padding: '6px 34px 0', boxShadow: `0 8px 0 ${C.ink}`}}>
						1 / 400 pages ✓
					</span>
				</div>
			) : null}
			<Sfx name="pop" at={cue('phone') - 6} volume={0.4} />
			{[0, 1, 2, 3, 4].map((i) => (
				<Sfx key={i} name="tick" at={cue('checking') + i * 14} volume={0.25} />
			))}
			<Sfx name="pop" at={pageAt} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 3. sister

const Sister: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const dropAt = cue('dropped');
	const land = dropAt + 8;
	const slide = interpolate(frame, [dropAt - 4, land], [0, 1], {...clamp, easing: EASE_OUT});
	const bounce = frame >= land ? Math.abs(Math.sin((frame - land) * 0.35)) * 40 * Math.exp(-(frame - land) * 0.1) : 0;
	const doorOpen = ramp(frame, cue('Then') - 6, cue('walked') + 6, EASE_IN_OUT);
	return (
		<AbsoluteFill>
			<Stage>
				{/* door */}
				<g transform="translate(910 660)">
					<rect x={-120} y={-340} width={240} height={680} rx={14} fill={C.ink} />
					<path d={`M -120 -340 L ${-120 + 240 * (1 - doorOpen * 0.7)} ${-340 + 30 * doorOpen} L ${-120 + 240 * (1 - doorOpen * 0.7)} ${340 - 30 * doorOpen} L -120 340 Z`} fill={C.orange} stroke={C.ink} strokeWidth={7} strokeLinejoin="round" />
				</g>
				<Desk x={430} />
				<At x={lerp(1000, 450, slide)} y={DESK_TOP - bounce} scale={1.15}>
					<Tomato />
				</At>
				<Character
					x={220}
					y={GROUND}
					scale={1.2}
					keys={[
						{at: 0, pose: 'slump', face: 'bored', look: [1, 0]},
						{at: dropAt, pose: 'idle', face: 'shock', look: [1, 0.5]},
						{at: cue('Pomodoro'), pose: 'point', face: 'happy', look: [1, 0.5]},
					]}
				/>
				<Character
					x={lerp(1010, 780, ramp(frame, cue('walked') - 6, cue('walked') + 12))}
					y={GROUND}
					scale={1.1}
					facing={-1}
					shirt={C.pink}
					seed={7}
					keys={[
						{at: 0, pose: 'walk', face: 'neutral'},
						{at: dropAt - 6, pose: 'idle', face: 'happy', look: [-1, 0.2]},
						{at: cue('Pomodoro'), pose: 'wave', face: 'wink'},
					]}
				/>
			</Stage>
			<Stamp text="POMODORO!" at={cue('Pomodoro')} x={400} y={420} size={92} />
			<Sfx name="whoosh" at={dropAt - 6} volume={0.4} />
			<Sfx name="thud" at={land} volume={0.7} />
			<Sfx name="ding" at={land + 6} volume={0.4} />
			<Sfx name="stamp" at={cue('Pomodoro')} volume={0.6} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 4. rule

const Rule: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, fps} = useScene();
	const workAt = cue('Work');
	const restAt = cue('rest');
	const workFill = ramp(frame, workAt, cueEnd('minutes') + 6, EASE_IN_OUT);
	const restFill = ramp(frame, restAt, restAt + 28, EASE_IN_OUT);
	return (
		<AbsoluteFill>
			<Stage>
				<PopIn at={workAt - 2} x={540} y={480}>
					<TimerRing progress={workFill} label="25:00" r={210} color={C.red} />
				</PopIn>
				{frame >= restAt - 2 ? (
					<PopIn at={restAt - 2} x={540} y={1000}>
						<TimerRing progress={restFill} label="5:00" r={120} color={C.teal} />
					</PopIn>
				) : null}
			</Stage>
			<Chip text="WORK 25" at={workAt} x={190} y={190} bg={C.red} color={C.white} size={60} rot={-4} />
			<Chip text="NO DISTRACTIONS" at={cue('Nothing')} x={730} y={820} bg={C.yellow} color={C.ink} size={48} rot={3} />
			<Chip text="REST 5" at={restAt} x={850} y={1000} bg={C.teal} color={C.white} size={60} rot={4} />
			<Sfx name="pop" at={workAt - 2} volume={0.45} />
			<Sfx name="tick" at={cue('Nothing')} volume={0.4} />
			<Sfx name="pop" at={restAt - 2} volume={0.45} />
			<Sfx name="ding" at={cue('5')} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 5. focus

const Focus: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, len, fps} = useScene();
	const drawerAt = cue('drawer');
	const phoneSlide = ramp(frame, cue('Phone'), drawerAt + 4, EASE_IN_OUT);
	const drawerOpen = frame < drawerAt + 8 ? ramp(frame, cue('Phone') - 4, cue('Phone') + 8) : 1 - ramp(frame, drawerAt + 8, drawerAt + 16);
	const timerOn = cue('Timer');
	const rang = cue('rang');
	const sh = shake(frame, rang, 8, 20);
	const ringShake = frame >= rang ? Math.sin((frame - rang) * 1.6) * 8 * Math.exp(-(frame - rang) * 0.08) : 0;
	const flip = Math.floor(frame / 7);
	const reading = frame >= cue('read');
	return (
		<AbsoluteFill>
			<Stage>
				<Desk x={620} drawer={drawerOpen} />
				{phoneSlide < 1 ? (
					<At x={lerp(700, 800, phoneSlide)} y={lerp(DESK_TOP - 90, GROUND - 190, phoneSlide)} scale={1 - phoneSlide * 0.3}>
						<Phone size={1} />
					</At>
				) : null}
				<At x={480 + ringShake} y={DESK_TOP} rot={ringShake * 0.8} scale={frame >= timerOn - 2 ? pop(frame, timerOn - 2, fps) * 1.1 : 0}>
					<Tomato label={frame >= rang ? 'DING!' : `${Math.max(0, 24 - Math.floor((frame - timerOn) / 8))}:${String(59 - ((frame - timerOn) % 60)).padStart(2, '0')}`} />
				</At>
				{/* reading book */}
				<g transform={`translate(700 ${DESK_TOP})`}>
					<path d="M -90 0 L -90 -34 L 0 -20 L 90 -34 L 90 0 Z" fill={C.white} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
					{reading && frame < rang
						? [0, 1, 2].map((k) => {
								const t = ((frame + k * 7) % 21) / 21;
								return <path key={k} d={`M 0 -22 Q ${30 * t} ${-70 * Math.sin(t * Math.PI)} ${-60 * t + 0} -22`} fill={C.white} stroke={C.ink} strokeWidth={4} opacity={1 - t} transform={`rotate(${-t * 40})`} />;
							})
						: null}
				</g>
				<Character
					x={250}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'neutral', look: [1, 0.3]},
						{at: cue('Phone'), pose: 'point', face: 'determined', look: [1, 0.8]},
						{at: cue('read'), pose: 'idle', face: 'determined', look: [1, 0.7]},
						{at: rang, pose: 'cheer', face: 'shock', look: [1, 0]},
					]}
				/>
				{frame >= rang ? (
					<PopIn at={rang} x={330} y={560}>
						<Sparkle size={36} />
					</PopIn>
				) : null}
			</Stage>
			<div style={{position: 'absolute', inset: 0, translate: `${sh.x}px ${sh.y}px`, pointerEvents: 'none'}} />
			<Chip text="PHONE: AWAY" at={cue('Phone')} x={540} y={220} bg={C.white} color={C.ink} size={56} rot={-3} />
			{frame >= timerOn ? <Chip text="TIMER ON" at={timerOn} x={540} y={350} bg={C.red} color={C.white} size={56} rot={2} /> : null}
			<Sfx name="whoosh" at={cue('Phone')} volume={0.35} />
			<Sfx name="thud" at={drawerAt + 8} volume={0.6} />
			<Sfx name="pop" at={timerOn} volume={0.45} />
			{[0, 1, 2, 3].map((i) => (
				<Sfx key={i} name="key" at={cue('read') + i * 14} volume={0.2} />
			))}
			<Sfx name="success" at={rang} volume={0.6} />
			<Sfx name="ding" at={rang + 4} volume={0.5} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 6. rest

const Rest: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const again = cue('again');
	const sip = cue('sip');
	const stare = cue('stare');
	const water = frame >= sip && frame < stare ? 1 - ramp(frame, sip, stare - 4) * 0.6 : frame >= stare ? 0.4 : 1;
	const flip = ramp(frame, again, again + 12, EASE_IN_OUT);
	return (
		<AbsoluteFill>
			<Stage>
				{/* window with moon */}
				<g transform="translate(790 520)">
					<rect x={-170} y={-240} width={340} height={440} rx={20} fill="#2B3A67" stroke={C.ink} strokeWidth={9} />
					<circle cx={40} cy={-90} r={62} fill={C.yellow} stroke={C.ink} strokeWidth={6} />
					<circle cx={64} cy={-108} r={52} fill="#2B3A67" />
					{[[-90, -170], [-30, -60], [100, 40], [-100, 60]].map(([sx, sy], i) => (
						<g key={i} transform={`translate(${sx} ${sy}) scale(${1 + Math.sin(frame * 0.2 + i) * 0.2})`}>
							<path d="M0 -12 L3 -3 L12 0 L3 3 L0 12 L-3 3 L-12 0 L-3 -3 Z" fill={C.white} />
						</g>
					))}
					<path d="M 0 -240 V 200 M -170 -20 H 170" stroke={C.ink} strokeWidth={9} />
				</g>
				<Desk x={430} />
				{/* tomato timer, flips at 'again' */}
				<At x={300} y={DESK_TOP} rot={flip * 360} scale={1}>
					<Tomato label={flip > 0.5 ? '25:00' : '5:00'} />
				</At>
				{/* water glass */}
				<At x={560} y={DESK_TOP}>
					<path d="M -30 -80 H 30 L 24 0 H -24 Z" fill={C.white} stroke={C.ink} strokeWidth={6} strokeLinejoin="round" />
					<rect x={-26} y={-80 + (1 - water) * 70 + 8} width={52} height={Math.max(0, 70 * water - 8)} fill={C.teal} opacity={0.8} />
				</At>
				<Character
					x={190}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'neutral'},
						{at: cue('Stretch'), pose: 'cheer', face: 'happy'},
						{at: sip, pose: 'idle', face: 'happy', look: [1, 0.4]},
						{at: stare, pose: 'idle', face: 'neutral', look: [1, -0.7]},
						{at: again, pose: 'point', face: 'determined', look: [1, 0.4]},
					]}
				/>
			</Stage>
			<Title text="5 MIN BREAK" at={2} y={190} size={104} accent={['BREAK']} accentColor={C.teal} />
			{frame >= again ? <Chip text="AGAIN!" at={again} x={540} y={1050} bg={C.red} color={C.white} size={64} rot={-3} /> : null}
			<Sfx name="whoosh" at={cue('Stretch')} volume={0.3} />
			<Sfx name="pop" at={sip} volume={0.4} />
			<Sfx name="whoosh" at={again} volume={0.35} />
			<Sfx name="ding" at={again + 10} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 7. rounds

const Rounds: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const marks = [cue('Four'), cue('rounds'), cue('later'), cue('finished')];
	const sixAt = cue('Six');
	const six = cue('6');
	const tower = interpolate(frame, [six, sixAt], [12, 6], clamp);
	return (
		<AbsoluteFill>
			<Stage>
				{marks.map((m, i) => {
					const fill = ramp(frame, m, m + 10);
					const p = pop(frame, m - 2, fps);
					return (
						<g key={i} transform={`translate(${190 + i * 233} 360) scale(${p})`}>
							<Tomato size={0.72} ring={fill * 360} />
							<g transform="translate(0 -40)">
								<circle r={20} fill={C.green} stroke={C.ink} strokeWidth={5} opacity={fill} />
								<path d="M -9 0 L -2 8 L 11 -8" fill="none" stroke={C.white} strokeWidth={6} strokeLinecap="round" opacity={fill} />
							</g>
						</g>
					);
				})}
				<BookTower x={760} baseY={GROUND} count={tower} sway={0.3} />
				<Character
					x={290}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'determined', look: [0.8, -0.2]},
						{at: six, pose: 'idle', face: 'shock', look: [1, -0.4]},
						{at: sixAt, pose: 'cheer', face: 'happy'},
					]}
				/>
				{frame >= sixAt ? <Confetti at={sixAt} x={540} y={700} count={50} /> : null}
			</Stage>
			{frame >= six - 4 ? <Counter from={12} to={6} a={six} b={sixAt} x={540} y={500} size={150} label="CHAPTERS LEFT" color={(v) => (v > 8 ? C.red : C.green)} /> : null}
			{marks.map((m, i) => (
				<Sfx key={i} name="tick" at={m + 4} volume={0.45} />
			))}
			<Sfx name="success" at={sixAt} volume={0.6} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 8. result

const Result: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, len, fps} = useScene();
	const done = cue('done');
	const slept = cue('slept');
	const walked = cue('walked');
	const smiling = cue('smiling');
	const shrink = ramp(frame, cue('all'), done, EASE_IN_OUT);
	const sleeping = frame >= slept && frame < cue('next') - 2;
	const sun = ramp(frame, cue('next'), cue('day') + 14, EASE_OUT);
	const night = frame < cue('next');
	const walk = ramp(frame, walked, smiling + 10);
	return (
		<AbsoluteFill>
			<AbsoluteFill style={{background: night ? '#2B3A67' : '#BFE9FF', opacity: night ? 0.35 : 0.45}} />
			<Stage>
				{night ? (
					<>
						<BookTower x={800} baseY={GROUND} count={12 * (1 - shrink)} sway={0} />
						<g transform="translate(250 640)">
							<rect x={-130} y={-70} width={260} height={90} rx={30} fill={C.white} stroke={C.ink} strokeWidth={7} />
							<text y={-8} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={50} fill={C.ink}>1:00 AM</text>
						</g>
						{sleeping ? (
							<g>
								<rect x={140} y={GROUND - 120} width={400} height={80} rx={26} fill={C.pink} stroke={C.ink} strokeWidth={7} />
								<circle cx={200} cy={GROUND - 150} r={50} fill={C.skin} stroke={C.ink} strokeWidth={7} />
								<path d="M 175 -150 q 12 8 24 0" transform={`translate(0 ${GROUND})`} stroke={C.ink} strokeWidth={5} fill="none" />
								{[0, 1, 2].map((k) => (
									<text key={k} x={260 + k * 56} y={GROUND - 230 - ((frame * 1.2 + k * 20) % 60) - k * 24} fontFamily={FONT} fontWeight={800} fontSize={54 - k * 6} fill={C.ink} opacity={0.8}>
										Z
									</text>
								))}
							</g>
						) : null}
						{!sleeping ? (
							<Character x={300} y={GROUND} scale={1.2} keys={[{at: 0, pose: 'idle', face: 'neutral'}, {at: done, pose: 'cheer', face: 'happy'}]} />
						) : null}
					</>
				) : (
					<>
						<circle cx={lerp(120, 300, sun)} cy={lerp(800, 470, sun)} r={90} fill={C.yellow} stroke={C.ink} strokeWidth={8} />
						{/* school building */}
						<g transform="translate(820 1180)">
							<rect x={-190} y={-480} width={380} height={480} fill={C.orange} stroke={C.ink} strokeWidth={8} />
							<path d="M -220 -480 L 0 -620 L 220 -480 Z" fill={C.red} stroke={C.ink} strokeWidth={8} strokeLinejoin="round" />
							<rect x={-60} y={-250} width={120} height={250} rx={8} fill={C.ink} />
							<text y={-380} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={54} fill={C.white}>SCHOOL</text>
						</g>
						<Character
							x={lerp(780, 400, walk)}
							y={GROUND}
							scale={1.2}
							facing={-1}
							keys={[
								{at: 0, pose: 'walk', face: 'neutral'},
								{at: smiling, pose: 'cheer', face: 'happy'},
							]}
						/>
						{frame >= smiling ? <Confetti at={smiling} x={540} y={700} count={60} /> : null}
					</>
				)}
			</Stage>
			{night ? (
				<Title text="12 / 12 DONE" at={done - 2} y={190} size={110} accent={['DONE']} accentColor={C.green} />
			) : (
				<Title text="EXAM DONE" at={cue('exam') - 4} y={190} size={120} />
			)}
			<Sfx name="tick" at={cue('all')} volume={0.4} />
			<Sfx name="success" at={done} volume={0.5} />
			<Sfx name="pop" at={slept} volume={0.35} />
			<Sfx name="whoosh" at={cue('next')} volume={0.35} />
			<Sfx name="success" at={smiling} volume={0.6} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 9. CTA

const Cta: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const justAt = cue('Just');
	const f = cue('timer');
	return (
		<AbsoluteFill>
			<Title text="PANIC? SET A TIMER" at={cue('panic')} y={190} size={100} accent={['TIMER']} accentColor={C.red} />
			{frame >= justAt ? (
				<div
					style={{
						position: 'absolute',
						left: 540,
						top: 470,
						translate: '-50% -50%',
						scale: String(pop(frame, justAt, fps)),
						fontFamily: FONT,
						fontWeight: 800,
						fontSize: 78,
						color: C.ink,
						background: C.yellow,
						border: `8px solid ${C.ink}`,
						borderRadius: 30,
						padding: '12px 44px 2px',
						boxShadow: `0 10px 0 ${C.ink}`,
						whiteSpace: 'nowrap',
					}}
				>
					JUST 25 MINUTES
				</div>
			) : null}
			<Stage>
				<Character
					x={400}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'shock'},
						{at: f - 4, pose: 'pointUp', face: 'determined'},
						{at: justAt, pose: 'cheer', face: 'happy'},
					]}
				/>
				<At x={760} y={GROUND - 20} rot={wobble(frame, 4, 0.2)} scale={pop(frame, f - 4, fps) * 1.7}>
					<Tomato label="25:00" />
				</At>
				<PopIn at={justAt + 6} x={230} y={640}>
					<Sparkle size={40} />
				</PopIn>
			</Stage>
			{frame >= justAt + 18 ? (
				<div
					style={{
						position: 'absolute',
						left: 700,
						top: 740,
						translate: '-50% -50%',
						scale: String(pop(frame, justAt + 18, fps)),
						fontFamily: FONT,
						fontWeight: 800,
						fontSize: 66,
						color: C.white,
						background: C.red,
						border: `8px solid ${C.ink}`,
						borderRadius: 999,
						padding: '12px 56px 2px',
						boxShadow: `0 10px 0 ${C.ink}`,
						whiteSpace: 'nowrap',
					}}
				>
					+ FOLLOW
				</div>
			) : null}
			<Sfx name="pop" at={cue('panic')} volume={0.4} />
			<Sfx name="pop" at={f - 4} volume={0.45} />
			<Sfx name="success" at={justAt} volume={0.5} />
			<Sfx name="ding" at={justAt + 18} volume={0.45} />
		</AbsoluteFill>
	);
};

export const scenes = {
	hook: Hook,
	stuck: Stuck,
	sister: Sister,
	rule: Rule,
	focus: Focus,
	rest: Rest,
	rounds: Rounds,
	result: Result,
	cta: Cta,
};

export const Story: React.FC<{timeline: Timeline; music?: string}> = ({timeline, music}) => (
	<StoryShell timeline={timeline} scenes={scenes} music={music} musicVolume={0.09} />
);
