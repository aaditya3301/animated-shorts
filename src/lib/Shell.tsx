import React, {createContext, useContext, useMemo} from 'react';
import {Audio} from '@remotion/media';
import {AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionStyle, FONT, H, PALETTES, PaletteCtx, THEME_DEFAULTS, ThemeId, W, usePalette} from './theme';
import {SceneProvider, Timeline, TimelineCtx, useScene} from './timeline';
import {Captions} from './captions';
import {Camera, Flash} from './Camera';
import {ramp} from './motion';

// ------------------------------------------------------------------ story meta (from story.json)

export type StoryMeta = {
	title?: string;
	theme?: ThemeId;
	captionStyle?: CaptionStyle;
	hookText?: string;
	keywords?: string[];
	camera?: 'auto' | 'static';
	transition?: 'fade' | 'whip' | 'cut';
	flash?: boolean;
	music?: string;
	musicVolume?: number;
	duck?: boolean;
};

/** Root.tsx provides the story's story.json here, so Story.tsx files don't need to pass it. */
export const StoryMetaCtx = createContext<StoryMeta>({});

// ------------------------------------------------------------------ sound

export type SfxName = 'pop' | 'tick' | 'ding' | 'whoosh' | 'thud' | 'stamp' | 'key' | 'success' | 'swoosh' | 'boing' | 'click' | 'riser';

/** Play a sound effect from public/sfx at frame `at` (relative to the current scene). */
export const Sfx: React.FC<{name: SfxName; at: number; volume?: number}> = ({name, at, volume = 0.5}) => (
	<Sequence from={Math.max(0, at)} layout="none" name={`sfx:${name}`}>
		<Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} />
	</Sequence>
);

// ------------------------------------------------------------------ backgrounds

export const Paper: React.FC<{tint?: string}> = ({tint}) => {
	const frame = useCurrentFrame();
	const P = usePalette();
	const drift = (frame * 0.4) % 60;
	return (
		<AbsoluteFill style={{background: `radial-gradient(circle at 50% 38%, ${P.paper} 0%, ${P.paper} 45%, ${tint ?? P.paper2} 100%)`}}>
			<AbsoluteFill style={{backgroundImage: `radial-gradient(${P.ink}22 3px, transparent 3.5px)`, backgroundSize: '60px 60px', backgroundPosition: `${drift}px ${drift}px`, opacity: 0.6}} />
		</AbsoluteFill>
	);
};

/** Blueprint grid ("sheet" look). */
export const Mint: React.FC = () => {
	const frame = useCurrentFrame();
	const P = usePalette();
	const drift = (frame * 0.25) % 80;
	return (
		<AbsoluteFill style={{background: `radial-gradient(circle at 50% 40%, ${P.paper} 0%, ${P.paper2} 100%)`}}>
			<AbsoluteFill
				style={{
					backgroundImage: `linear-gradient(${P.ink}14 2px, transparent 2px), linear-gradient(90deg, ${P.ink}14 2px, transparent 2px), linear-gradient(${P.ink}0A 1px, transparent 1px), linear-gradient(90deg, ${P.ink}0A 1px, transparent 1px)`,
					backgroundSize: '80px 80px, 80px 80px, 20px 20px, 20px 20px',
					backgroundPosition: `0 ${drift}px, 0 ${drift}px, 0 ${drift}px, 0 ${drift}px`,
				}}
			/>
			<div style={{position: 'absolute', left: 26, top: 760, rotate: '-90deg', transformOrigin: 'left top', fontFamily: 'monospace', fontSize: 22, letterSpacing: 6, color: P.ink, opacity: 0.35}}>
				SHEET · ANIMATED SHORTS
			</div>
		</AbsoluteFill>
	);
};

/** Dark canvas with a warm spotlight, soft stars and a slow glow. */
export const Night: React.FC = () => {
	const frame = useCurrentFrame();
	const P = usePalette();
	const pulse = 0.85 + Math.sin(frame * 0.05) * 0.15;
	return (
		<AbsoluteFill style={{background: `radial-gradient(circle at 50% 42%, #2A2440 0%, ${P.paper} 55%, ${P.paper2} 100%)`}}>
			<AbsoluteFill style={{background: `radial-gradient(circle at 50% 48%, ${P.glow} 0%, transparent 45%)`, opacity: pulse}} />
			<AbsoluteFill style={{backgroundImage: 'radial-gradient(rgba(255,255,255,0.35) 1.5px, transparent 2px)', backgroundSize: '97px 113px', backgroundPosition: `${(frame * 0.2) % 97}px 0`, opacity: 0.35}} />
		</AbsoluteFill>
	);
};

const Background: React.FC<{theme: ThemeId}> = ({theme}) => (theme === 'night' ? <Night /> : theme === 'mint' ? <Mint /> : <Paper />);

// ------------------------------------------------------------------ hook headline (three-layer hook: on-screen text)

/** Visible on frame 0 (so the first frame works as a thumbnail) and fades out near `until` seconds. */
export const HookHeadline: React.FC<{text: string; until: number}> = ({text, until}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const P = usePalette();
	const end = Math.round(until * fps);
	if (frame > end + 8) return null;
	const out = ramp(frame, end, end + 8);
	const size = text.length > 22 ? 76 : 92;
	return (
		<div style={{position: 'absolute', top: 120, left: 60, width: W - 120, textAlign: 'center', opacity: 1 - out, translate: `0 ${-out * 30}px`}}>
			<span
				style={{
					display: 'inline-block',
					fontFamily: FONT,
					fontWeight: 800,
					fontSize: size,
					lineHeight: 1.05,
					padding: '18px 34px 8px',
					borderRadius: 22,
					color: P.id === 'night' ? '#14121F' : P.chipText,
					background: P.id === 'night' ? P.accent : P.chipBg,
					boxShadow: `0 10px 0 ${P.id === 'night' ? '#000' : P.line}`,
					rotate: `${-1.5 + Math.sin(frame * 0.12) * 0.6}deg`,
					textTransform: 'uppercase',
				}}
			>
				{text}
			</span>
		</div>
	);
};

// ------------------------------------------------------------------ scenes

const Placeholder: React.FC = () => {
	const {scene} = useScene();
	const P = usePalette();
	return (
		<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', padding: 80, fontFamily: FONT}}>
			<div style={{fontSize: 70, fontWeight: 800, color: P.text}}>[{scene.id}]</div>
			<div style={{fontSize: 44, color: P.textSoft, textAlign: 'center', marginTop: 20}}>{scene.text}</div>
		</AbsoluteFill>
	);
};

const SceneIn: React.FC<{kind: 'fade' | 'whip' | 'cut'; children: React.ReactNode}> = ({kind, children}) => {
	const frame = useCurrentFrame();
	if (kind === 'cut') return <AbsoluteFill>{children}</AbsoluteFill>;
	if (kind === 'whip') {
		const t = ramp(frame, 0, 7);
		return <AbsoluteFill style={{translate: `${(1 - t) * 700}px 0`, filter: t < 1 ? `blur(${(1 - t) * 18}px)` : undefined}}>{children}</AbsoluteFill>;
	}
	const t = ramp(frame, 0, 6);
	return <AbsoluteFill style={{opacity: interpolate(t, [0, 1], [0, 1]), scale: String(interpolate(t, [0, 1], [1.04, 1]))}}>{children}</AbsoluteFill>;
};

export type SceneMap = Record<string, React.FC>;

/** Music volume that dips while the narrator speaks. */
const useDuck = (timeline: Timeline, base: number, enabled: boolean) => {
	const {fps, durationInFrames} = useVideoConfig();
	return useMemo(() => {
		const n = durationInFrames;
		const speech = new Float32Array(n);
		if (enabled) {
			for (const s of timeline.scenes)
				for (const w of s.words) {
					const a = Math.max(0, Math.floor((w.s - 0.12) * fps));
					const b = Math.min(n - 1, Math.ceil((w.e + 0.25) * fps));
					for (let f = a; f <= b; f++) speech[f] = 1;
				}
			// smooth (attack ~4 frames, release ~10 frames)
			let v = 0;
			for (let f = 0; f < n; f++) {
				v += (speech[f] - v) * (speech[f] > v ? 0.35 : 0.1);
				speech[f] = v;
			}
		}
		return (f: number) => {
			const fade = interpolate(f, [0, fps * 0.5, n - fps * 1.5, n], [0, 1, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
			const duck = enabled ? 1 - 0.55 * (speech[Math.min(n - 1, Math.max(0, f))] ?? 0) : 1;
			return base * fade * duck;
		};
	}, [timeline, base, enabled, fps, durationInFrames]);
};

export const StoryShell: React.FC<{
	timeline: Timeline;
	scenes: SceneMap;
	music?: string;
	musicVolume?: number;
	background?: React.ReactNode;
	captions?: boolean;
	theme?: ThemeId;
	captionStyle?: CaptionStyle;
	hookText?: string;
}> = (props) => {
	const meta = useContext(StoryMetaCtx);
	const {timeline, scenes, captions = true, background} = props;
	const theme: ThemeId = props.theme ?? meta.theme ?? 'paper';
	const palette = PALETTES[theme] ?? PALETTES.paper;
	const captionStyle: CaptionStyle = props.captionStyle ?? meta.captionStyle ?? THEME_DEFAULTS[theme].caption;
	const hookText = props.hookText ?? meta.hookText;
	const music = props.music ?? meta.music ?? THEME_DEFAULTS[theme].music;
	const musicVolume = props.musicVolume ?? meta.musicVolume ?? 0.1;
	const camera = meta.camera ?? 'auto';
	const transition = meta.transition ?? 'fade';
	const {fps} = useVideoConfig();
	const allWords = useMemo(() => timeline.scenes.flatMap((s) => s.words), [timeline]);
	const volume = useDuck(timeline, musicVolume, meta.duck !== false);
	const hookUntil = Math.min(3.2, timeline.scenes[0] ? timeline.scenes[0].end : 3);

	return (
		<PaletteCtx.Provider value={palette}>
			<TimelineCtx.Provider value={timeline}>
				<AbsoluteFill style={{background: palette.paper, width: W, height: H, overflow: 'hidden'}}>
					{background ?? <Background theme={theme} />}
					{timeline.scenes.map((sc, i) => {
						const Comp = scenes[sc.id] ?? Placeholder;
						const from = Math.round(sc.start * fps);
						const to = Math.round(sc.end * fps);
						// alternate push-in / gentle pull-back so holds are never static
						const creep = camera === 'static' ? 0 : i % 3 === 2 ? -0.00035 : 0.0007;
						return (
							<Sequence key={sc.id} name={sc.id} from={from} durationInFrames={Math.max(1, to - from)}>
								<SceneProvider scene={sc}>
									<SceneIn kind={i === 0 ? 'cut' : transition}>
										<Camera creep={creep} keys={[{at: 0, zoom: creep < 0 ? 1.05 : 1}]}>
											<Comp />
										</Camera>
									</SceneIn>
								</SceneProvider>
							</Sequence>
						);
					})}
					{meta.flash && timeline.scenes[1] ? <Flash at={Math.round(timeline.scenes[1].start * fps)} /> : null}
					{hookText ? <HookHeadline text={hookText} until={hookUntil} /> : null}
					{captions ? <Captions words={allWords} style={captionStyle} keywords={meta.keywords} hideUntil={captionStyle === 'highlight' && hookText ? hookUntil : 0} /> : null}
					<Audio src={staticFile(timeline.audio)} />
					{music ? <Audio src={staticFile(music)} loop volume={volume} /> : null}
				</AbsoluteFill>
			</TimelineCtx.Provider>
		</PaletteCtx.Provider>
	);
};
