import React from 'react';
import {AbsoluteFill, Easing, interpolate, random, useCurrentFrame} from 'remotion';
import {Character} from '../../lib/Character';
import {
	At,
	Ball,
	Basket,
	Checkbox,
	Clock,
	Confetti,
	Cup,
	Laptop,
	MessageIcon,
	Phone,
	PopIn,
	Sparkle,
	Stage,
	StickyNote,
	ThoughtBubble,
	TimerRing,
	Weight,
} from '../../lib/props';
import {Chip, Counter, Stamp, Strike, Title} from '../../lib/text';
import {Sfx, StoryShell} from '../../lib/Shell';
import {useScene} from '../../lib/timeline';
import {C, FONT} from '../../lib/theme';
import {EASE_IN_OUT, EASE_OUT, lerp, pop, ramp, shake, wobble} from '../../lib/motion';
import type {Timeline} from '../../lib/timeline';

const NOTE_COLORS = [C.yellow, C.pink, C.teal, C.yellow, C.orange, C.pink];
const GROUND = 1180;

/** A wobbling pile of sticky notes. `count` can be fractional while growing. */
const NotePile: React.FC<{x: number; count: number; sway: number; leaving?: (i: number) => number}> = ({x, count, sway, leaving}) => {
	const frame = useCurrentFrame();
	const n = Math.ceil(count);
	return (
		<g>
			{Array.from({length: n}).map((_, i) => {
				const grow = Math.min(1, count - i);
				const gone = leaving ? leaving(i) : 0; // 0..1 flying away
				const rot = (random(`rot${i}`) - 0.5) * 22 + Math.sin(frame * 0.15) * sway * i * 0.25 + gone * 200;
				const px = x + (random(`x${i}`) - 0.5) * 30 + Math.sin(frame * 0.15) * sway * i * 1.4 + gone * 700;
				const py = GROUND - 62 - i * 64 - gone * 900;
				return (
					<At key={i} x={px} y={py} rot={rot} scale={Math.max(0, grow) * 1} opacity={1 - gone}>
						<StickyNote color={NOTE_COLORS[i % NOTE_COLORS.length]} size={118} />
					</At>
				);
			})}
		</g>
	);
};

// ------------------------------------------------------------------ 1. hook

const Hook: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const grownBy = cue('tasks');
	const count = interpolate(frame, [cue('had'), grownBy], [0, 11], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const cardAt = cue('one');
	const drop = pop(frame, cardAt, fps, 12);
	return (
		<AbsoluteFill>
			<Stage>
				<NotePile x={790} count={count} sway={frame > cue('Then') ? 0.6 : 2.2} />
				<Character
					x={360}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'bored', look: [0.8, -0.4]},
						{at: grownBy, pose: 'slump', face: 'sad', look: [0.8, -0.6]},
						{at: cue('Then'), pose: 'idle', face: 'shock', look: [0.3, -1]},
						{at: cue('fixed'), pose: 'pointUp', face: 'happy', look: [0.3, -1]},
					]}
				/>
				{frame >= cardAt ? (
					<g transform={`translate(590 ${lerp(-200, 650, drop)})`}>
						<g transform={`rotate(${frame * 2})`} opacity={0.5}>
							{Array.from({length: 12}).map((_, i) => (
								<path key={i} d="M 0 0 L -22 -230 L 22 -230 Z" fill={C.yellow} transform={`rotate(${i * 30})`} />
							))}
						</g>
						<rect x={-130} y={-80} width={260} height={160} rx={24} fill={C.white} stroke={C.ink} strokeWidth={8} />
						<text y={28} textAnchor="middle" fontFamily={FONT} fontWeight={800} fontSize={86} fill={C.orange}>
							2 MIN
						</text>
					</g>
				) : null}
			</Stage>
			<Counter from={0} to={47} a={cue('had')} b={cue('unfinished') + 4} x={540} y={480} size={190} label="UNFINISHED TASKS" />
			{[0, 0.25, 0.5, 0.75, 1].map((k) => (
				<Sfx key={k} name="tick" at={Math.round(lerp(cue('had'), cue('unfinished'), k))} volume={0.35} />
			))}
			<Sfx name="whoosh" at={cardAt - 4} volume={0.4} />
			<Sfx name="ding" at={cardAt + 8} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 2. phone instead

const PhoneScene: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const listIn = cue('opened');
	const swap = cue('then');
	const listX = interpolate(frame, [listIn - 4, listIn + 6, swap, swap + 8], [-500, 90, 90, -560], {
		extrapolateLeft: 'clamp',
		extrapolateRight: 'clamp',
		easing: EASE_IN_OUT,
	});
	const hasPhone = frame >= swap;
	return (
		<AbsoluteFill>
			{/* to-do list card */}
			<div
				style={{
					position: 'absolute',
					left: listX,
					top: 380,
					width: 420,
					padding: '24px 34px',
					background: C.white,
					border: `8px solid ${C.ink}`,
					borderRadius: 28,
					rotate: '-4deg',
					boxShadow: `0 12px 0 ${C.ink}`,
					fontFamily: FONT,
				}}
			>
				<div style={{fontSize: 64, fontWeight: 800, color: C.ink}}>TO-DO</div>
				{[260, 200, 280, 170, 240, 210].map((w, i) => (
					<div key={i} style={{display: 'flex', alignItems: 'center', gap: 18, marginTop: 18}}>
						<div style={{width: 38, height: 38, border: `6px solid ${C.ink}`, borderRadius: 8}} />
						<div style={{width: w, height: 14, borderRadius: 7, background: C.inkSoft, opacity: 0.35}} />
					</div>
				))}
			</div>
			<Stage>
				{hasPhone ? (
					<PopIn at={swap + 2} x={830} y={360}>
						<Clock hours={7 + Math.max(0, frame - swap) * 0.09} size={1.05} />
					</PopIn>
				) : null}
				<Character
					x={hasPhone ? 540 : 700}
					y={GROUND}
					scale={1.3}
					keys={[
						{at: 0, pose: 'idle', face: 'neutral', look: [-1, 0]},
						{at: cue('list'), pose: 'idle', face: 'bored', look: [-1, 0.2]},
						{at: swap, pose: 'holdPhone', face: 'happy', look: [0.6, 0.6]},
					]}
					hands={{r: hasPhone ? <g transform={`scale(${pop(frame, swap, fps)})`}><Phone scroll={Math.max(0, frame - swap) * 0.12} /></g> : null}}
				/>
			</Stage>
			<Chip text="3 hours later..." at={cue('phone')} x={330} y={300} bg={C.yellow} color={C.ink} size={52} rot={-4} />
			<Sfx name="whoosh" at={listIn - 4} volume={0.35} />
			<Sfx name="whoosh" at={swap} volume={0.35} />
			<Sfx name="pop" at={swap + 2} volume={0.5} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 3. why

const Why: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const dropAt = cue('Big');
	const land = dropAt + 9;
	const d = interpolate(frame, [dropAt, land], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.quad)});
	const sh = shake(frame, land, 22);
	return (
		<AbsoluteFill style={{translate: `${sh.x}px ${sh.y}px`}}>
			<Title text="LAZY?" at={1} y={170} size={170} color={C.ink} />
			<Strike at={cue('laziness')} x={540} y={265} w={520} />
			<Stage>
				{frame >= dropAt ? (
					<At x={790} y={lerp(-300, GROUND - 100, d)}>
						<Weight label="TASK" size={1.15} />
					</At>
				) : null}
				<Character
					x={330}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'shrug', face: 'neutral'},
						{at: land, pose: 'idle', face: 'shock', look: [1, 0]},
						{at: cue('heavy'), pose: 'slump', face: 'sad', look: [1, 0.3]},
						{at: cue('brain'), pose: 'think', face: 'bored', look: [0.5, -1]},
					]}
				/>
				{frame >= cue('brain') ? (
					<At x={560} y={500} scale={pop(frame, cue('brain'), fps)}>
						<ThoughtBubble w={420} h={230} />
					</At>
				) : null}
			</Stage>
			<Stamp text="LATER" at={cue('later')} x={560} y={500} size={110} />
			<Sfx name="whoosh" at={dropAt - 2} volume={0.3} />
			<Sfx name="thud" at={land} volume={0.8} />
			<Sfx name="pop" at={cue('brain')} volume={0.45} />
			<Sfx name="stamp" at={cue('later')} volume={0.7} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 4. the rule

const Rule: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const ringAt = cue('tried');
	const fill = ramp(frame, cue('two-minute'), cue('rule') + 16, EASE_IN_OUT);
	const tw = cue('two-minute');
	return (
		<AbsoluteFill>
			<Stage>
				<g transform={`translate(540 470) rotate(${frame * 0.8})`} opacity={0.35 * pop(frame, ringAt, fps)}>
					{Array.from({length: 16}).map((_, i) => (
						<path key={i} d="M 0 0 L -40 -520 L 40 -520 Z" fill={C.yellow} transform={`rotate(${i * 22.5})`} />
					))}
				</g>
				<PopIn at={ringAt} x={540} y={470}>
					<TimerRing progress={fill} label="2:00" r={190} />
				</PopIn>
			</Stage>
			<Title text="THE 2-MINUTE RULE" at={tw} y={720} size={104} gap={4} accent={['2-minute']} />
			<Chip text="< 2 min" at={cue('less')} x={265} y={1000} bg={C.white} color={C.ink} size={62} rot={-3} />
			{frame >= cue('do') ? (
				<div
					style={{
						position: 'absolute',
						left: 490,
						top: 960,
						fontFamily: FONT,
						fontWeight: 800,
						fontSize: 90,
						color: C.ink,
						translate: `${wobble(frame, 8, 0.3)}px 0`,
						opacity: ramp(frame, cue('do'), cue('do') + 4),
					}}
				>
					→
				</div>
			) : null}
			<Chip text="DO IT NOW" at={cue('right')} x={800} y={1000} bg={C.green} color={C.white} size={62} rot={3} />
			<Sfx name="pop" at={ringAt} volume={0.45} />
			<Sfx name="ding" at={cue('rule')} volume={0.5} />
			<Sfx name="pop" at={cue('less')} volume={0.45} />
			<Sfx name="success" at={cue('right')} volume={0.45} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 5. small tasks

const Small: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, fps} = useScene();
	const rows = [
		{icon: <MessageIcon />, label: 'Reply to that msg', time: '20 sec', in: cue('Reply'), done: cueEnd('message')},
		{icon: <Cup />, label: 'Wash one cup', time: '40 sec', in: cue('Wash'), done: cueEnd('cup')},
		{icon: <Basket />, label: 'Clothes → basket', time: '15 sec', in: cue('Throw'), done: cueEnd('basket')},
	];
	return (
		<AbsoluteFill>
			<Title text="UNDER 2 MIN?" at={0} y={150} size={96} accent={['2']} />
			{rows.map((r, i) => {
				const y = 380 + i * 250;
				const slide = ramp(frame, r.in - 3, r.in + 7);
				const checked = ramp(frame, r.done, r.done + 8);
				if (frame < r.in - 3) return null;
				return (
					<div
						key={i}
						style={{
							position: 'absolute',
							left: 70 + (1 - slide) * 900,
							top: y,
							width: 940,
							height: 200,
							background: checked > 0.5 ? '#E3F8EC' : C.white,
							border: `8px solid ${C.ink}`,
							borderRadius: 34,
							boxShadow: `0 10px 0 ${C.ink}`,
							rotate: `${(i % 2 ? 1 : -1) * 1.5}deg`,
						}}
					>
						<svg width={200} height={200} viewBox="-100 -100 200 200" style={{position: 'absolute', left: 10, top: 0, overflow: 'visible'}}>
							<g transform={`rotate(${checked > 0 ? wobble(frame - r.done, 8 * (1 - checked), 0.8) : 0})`}>{r.icon}</g>
						</svg>
						<div style={{position: 'absolute', left: 210, top: 34, fontFamily: FONT, fontWeight: 800, fontSize: 64, color: C.ink, textDecoration: checked > 0.9 ? 'line-through' : 'none', textDecorationThickness: 7}}>
							{r.label}
						</div>
						<div style={{position: 'absolute', left: 212, top: 116, fontFamily: FONT, fontWeight: 700, fontSize: 40, color: C.inkSoft}}>⏱ {r.time}</div>
						<svg width={120} height={120} viewBox="-60 -60 120 120" style={{position: 'absolute', right: 30, top: 40, overflow: 'visible'}}>
							<g transform={`scale(${1 + 0.25 * Math.sin(Math.min(1, checked) * Math.PI)})`}>
								<Checkbox checked={checked} size={86} />
							</g>
						</svg>
					</div>
				);
			})}
			{rows.map((r, i) => (
				<React.Fragment key={i}>
					<Sfx name="whoosh" at={r.in - 4} volume={0.25} />
					<Sfx name="tick" at={r.done} volume={0.5} />
					<Sfx name="pop" at={r.done + 1} volume={0.4} />
				</React.Fragment>
			))}
			{frame >= rows[2].done + 4 ? (
				<Stage>
					<PopIn at={rows[2].done + 4} x={960} y={330}>
						<Sparkle size={44} />
					</PopIn>
					<PopIn at={rows[2].done + 7} x={110} y={1120}>
						<Sparkle size={34} color={C.teal} />
					</PopIn>
				</Stage>
			) : null}
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 6. big tasks

const Big: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, cueEnd, fps} = useScene();
	const shrinkAt = cue('first');
	const s = ramp(frame, shrinkAt, shrinkAt + 14, EASE_IN_OUT);
	const lapAt = cue('Open');
	const lid = ramp(frame, lapAt + 3, lapAt + 14, EASE_OUT);
	const typeA = cue('Write');
	const typeB = cueEnd('line') + 6;
	const line = 'Step 1: just begin.';
	const n = Math.round(interpolate(frame, [typeA, typeB], [0, line.length], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
	return (
		<AbsoluteFill>
			<Stage>
				<At x={lerp(540, 880, s)} y={lerp(600, 290, s)} scale={pop(frame, 0, fps) * lerp(1.45, 0.55, s)}>
					<Weight label={s > 0.5 ? '2 MIN' : 'TASK'} color={s > 0.5 ? C.teal : C.ink} />
				</At>
				<Character
					x={230}
					y={GROUND}
					scale={1.15}
					keys={[
						{at: 0, pose: 'idle', face: 'shock', look: [1, -0.6]},
						{at: shrinkAt, pose: 'idle', face: 'determined', look: [1, -0.8]},
						{at: lapAt, pose: 'point', face: 'determined', look: [1, 0.2]},
						{at: cueEnd('line'), pose: 'point', face: 'wink', look: [1, 0.2]},
					]}
				/>
				{frame >= lapAt ? (
					<At x={680} y={GROUND - 30} scale={pop(frame, lapAt, fps) * 1.05}>
						<Laptop open={lid}>
							<text x={-150} y={-150} fontFamily={FONT} fontWeight={700} fontSize={40} fill={C.yellow}>
								{line.slice(0, n)}
								{Math.floor(frame / 8) % 2 ? '|' : ' '}
							</text>
							{[-95, -60, -25].map((yy, i) => (
								<rect key={i} x={-150} y={yy} width={[220, 260, 140][i]} height={12} rx={6} fill={C.white} opacity={0.12} />
							))}
						</Laptop>
					</At>
				) : null}
			</Stage>
			<Sfx name="thud" at={0} volume={0.5} />
			<Sfx name="whoosh" at={shrinkAt} volume={0.35} />
			<Sfx name="pop" at={lapAt} volume={0.45} />
			{Array.from({length: Math.max(0, Math.floor((typeB - typeA) / 3))}).map((_, i) => (
				<Sfx key={i} name="key" at={typeA + i * 3} volume={0.35} />
			))}
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 7. momentum

const hillY = (x: number) => GROUND - 250 * Math.exp(-(((x - 560) / 190) ** 2));

const Momentum: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, len} = useScene();
	const crest = cue('Once');
	const R = 62;
	// slow, effortful push to the top; then it rolls away on its own
	const up = ramp(frame, 4, crest, Easing.bezier(0.3, 0.1, 0.4, 1));
	const down = interpolate(frame, [crest, len], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.cubic)});
	const ballX = frame < crest ? lerp(300, 560, up) + wobble(frame, 4, 0.9) * (1 - up) : lerp(560, 1500, down);
	const ballY = hillY(ballX) - R;
	const raviX = frame < crest ? ballX - 120 : lerp(440, 470, ramp(frame, crest, crest + 10));
	const progress = frame < crest ? lerp(0.04, 0.2, up) : lerp(0.2, 1, ramp(frame, crest, crest + 40));
	const hill = Array.from({length: 55}, (_, i) => {
		const x = -20 + i * 21;
		return `${i ? 'L' : 'M'} ${x} ${hillY(x).toFixed(1)}`;
	}).join(' ');
	return (
		<AbsoluteFill>
			{frame < crest ? (
				<Title text="STARTING = HARDEST PART" at={2} y={180} size={86} accent={['hardest']} />
			) : (
				<Title text="THEN IT ROLLS" at={crest} y={180} size={100} accent={['rolls']} accentColor={C.green} />
			)}
			<div style={{position: 'absolute', left: 140, top: 450, width: 800, fontFamily: FONT}}>
				<div style={{fontSize: 44, fontWeight: 800, color: C.ink, letterSpacing: 2}}>MOMENTUM</div>
				<div style={{height: 56, border: `7px solid ${C.ink}`, borderRadius: 30, background: C.white, overflow: 'hidden', marginTop: 8}}>
					<div style={{width: `${progress * 100}%`, height: '100%', background: progress > 0.6 ? C.green : C.orange}} />
				</div>
			</div>
			<Stage>
				<path d={`${hill} L 1200 1400 L -20 1400 Z`} fill="#9BD8A4" stroke={C.ink} strokeWidth={8} strokeLinejoin="round" />
				<At x={ballX} y={ballY}>
					<Ball r={R} spin={(ballX / R) * (180 / Math.PI)} />
				</At>
				<Character
					x={raviX}
					y={hillY(raviX) + 4}
					scale={0.95}
					keys={[
						{at: 0, pose: 'push', face: 'determined'},
						{at: crest, pose: 'cheer', face: 'happy', look: [1, 0]},
					]}
				/>
			</Stage>
			<Sfx name="whoosh" at={crest} volume={0.45} />
			<Sfx name="ding" at={crest + 30} volume={0.35} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 8. result

const Result: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue} = useScene();
	const a = cue('from');
	const b = cue('3');
	return (
		<AbsoluteFill>
			<Chip text="1 WEEK LATER" at={1} x={540} y={200} bg={C.yellow} color={C.ink} size={58} rot={-2} />
			<Stage>
				<NotePile x={820} count={11} sway={0.8} leaving={(i) => ramp(frame, lerp(b, a, i / 11), lerp(b, a, i / 11) + 16, Easing.in(Easing.quad)) * (i > 0 ? 1 : 0)} />
				<Character
					x={330}
					y={GROUND}
					scale={1.25}
					keys={[
						{at: 0, pose: 'idle', face: 'neutral', look: [1, -0.4]},
						{at: a, pose: 'idle', face: 'shock', look: [1, -0.8]},
						{at: b, pose: 'cheer', face: 'happy'},
					]}
				/>
				<Confetti at={b} x={540} y={760} count={70} />
			</Stage>
			<Counter from={47} to={3} a={a} b={b} x={540} y={470} size={250} label="TASKS LEFT" color={(v) => (v > 10 ? C.red : C.green)} />
			{[0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => (
				<Sfx key={k} name="tick" at={Math.round(lerp(a, b, k))} volume={0.3} />
			))}
			<Sfx name="success" at={b} volume={0.6} />
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ 9. CTA

const Cta: React.FC = () => {
	const frame = useCurrentFrame();
	const {cue, fps} = useScene();
	const f = cue('send');
	return (
		<AbsoluteFill>
			<Title text="TRY IT ONCE TODAY" at={cue('Try')} y={190} size={96} times={[cue('Try'), cue('it'), cue('once'), cue('today')]} accent={['today']} />
			{frame >= f ? (
				<div
					style={{
						position: 'absolute',
						left: 540,
						top: 470,
						translate: '-50% -50%',
						scale: String(pop(frame, f, fps) * (1 + Math.sin((frame - f) * 0.35) * 0.04)),
						fontFamily: FONT,
						fontWeight: 800,
						fontSize: 70,
						color: C.white,
						background: C.red,
						border: `8px solid ${C.ink}`,
						borderRadius: 999,
						padding: '14px 60px 4px',
						boxShadow: `0 10px 0 ${C.ink}`,
						whiteSpace: 'nowrap',
					}}
				>
					➤ SEND TO A FRIEND
				</div>
			) : null}
			<Stage>
				<Character x={540} y={GROUND} scale={1.25} keys={[{at: 0, pose: 'wave', face: 'happy'}, {at: f, pose: 'pointUp', face: 'wink'}]} />
				<PopIn at={f + 4} x={260} y={420}>
					<Sparkle size={40} />
				</PopIn>
				<PopIn at={f + 8} x={830} y={540}>
					<Sparkle size={32} color={C.teal} />
				</PopIn>
			</Stage>
			<Sfx name="pop" at={cue('Try')} volume={0.4} />
			<Sfx name="success" at={f} volume={0.5} />
		</AbsoluteFill>
	);
};

export const scenes = {
	hook: Hook,
	phone: PhoneScene,
	why: Why,
	rule: Rule,
	small: Small,
	big: Big,
	momentum: Momentum,
	result: Result,
	cta: Cta,
};

export const Story: React.FC<{timeline: Timeline; music?: string}> = ({timeline, music}) => (
	<StoryShell timeline={timeline} scenes={scenes} music={music} musicVolume={0.09} />
);
