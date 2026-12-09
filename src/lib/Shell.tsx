import React, {useMemo} from 'react';
import {Audio} from '@remotion/media';
import {AbsoluteFill, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {C, CAPTION_Y, FONT, H, W} from './theme';
import {SceneProvider, Timeline, TimelineCtx, Word, useScene} from './timeline';
import {pop, ramp} from './motion';

// ------------------------------------------------------------------ sound

export type SfxName = 'pop' | 'tick' | 'ding' | 'whoosh' | 'thud' | 'stamp' | 'key' | 'success';

/** Play a sound effect from public/sfx at frame `at` (relative to the current scene). */
export const Sfx: React.FC<{name: SfxName; at: number; volume?: number}> = ({name, at, volume = 0.5}) => (
	<Sequence from={Math.max(0, at)} layout="none" name={`sfx:${name}`}>
		<Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} />
	</Sequence>
);

// ------------------------------------------------------------------ background

export const Paper: React.FC<{tint?: string}> = ({tint = C.paper2}) => {
	const frame = useCurrentFrame();
	const drift = (frame * 0.4) % 60;
	return (
		<AbsoluteFill style={{background: `radial-gradient(circle at 50% 38%, ${C.paper} 0%, ${C.paper} 45%, ${tint} 100%)`}}>
			<AbsoluteFill
				style={{
					backgroundImage: `radial-gradient(${C.ink}22 3px, transparent 3.5px)`,
					backgroundSize: '60px 60px',
					backgroundPosition: `${drift}px ${drift}px`,
					opacity: 0.6,
				}}
			/>
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------------ captions

type Page = {words: Word[]; s: number; e: number};

const clean = (w: string) => w.replace(/[.,;:]+$/g, '').replace(/\.\.\.$/, '');

const toPages = (words: Word[], maxWords = 3, maxChars = 16): Page[] => {
	const pages: Page[] = [];
	let cur: Word[] = [];
	const flush = () => {
		if (cur.length) pages.push({words: cur, s: cur[0].s, e: cur[cur.length - 1].e});
		cur = [];
	};
	words.forEach((w, i) => {
		const prev = words[i - 1];
		const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
		if (cur.length && (cur.length >= maxWords || chars > maxChars || (prev && w.s - prev.e > 0.45))) flush();
		cur.push(w);
		if (/[.!?:…]$/.test(w.w) || /[,]$/.test(w.w)) flush();
	});
	flush();
	return pages;
};

export const Captions: React.FC<{words: Word[]; y?: number; size?: number}> = ({words, y = CAPTION_Y, size = 92}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const pages = useMemo(() => toPages(words), [words]);
	const t = frame / fps;
	const idx = pages.findIndex((p, i) => t >= p.s - 0.05 && t < (pages[i + 1]?.s ?? p.e + 0.6) - 0.05 && t < p.e + 0.6);
	if (idx < 0) return null;
	const page = pages[idx];
	const appear = Math.round((page.s - 0.05) * fps);
	const s = pop(frame, appear, fps, 12);
	return (
		<div
			style={{
				position: 'absolute',
				top: y,
				left: 50,
				width: W - 100,
				textAlign: 'center',
				fontFamily: FONT,
				fontWeight: 800,
				fontSize: size,
				lineHeight: 1.1,
				scale: String(0.85 + 0.15 * s),
			}}
		>
			{page.words.map((w, i) => {
				const active = t >= w.s - 0.03 && t < (page.words[i + 1]?.s ?? page.e + 0.6);
				return (
					<span
						key={i}
						style={{
							display: 'inline-block',
							margin: `0 ${size * 0.2}px`,
							color: active ? C.yellow : C.white,
							scale: active ? '1.08' : '1',
							WebkitTextStroke: `${size * 0.15}px ${C.ink}`,
							paintOrder: 'stroke fill',
							textShadow: `0 ${size * 0.08}px 0 ${C.ink}`,
						}}
					>
						{clean(w.w)}
					</span>
				);
			})}
		</div>
	);
};

// ------------------------------------------------------------------ scenes

/** Fallback for scenes that have no component yet: shows the script so drafts still render. */
const Placeholder: React.FC = () => {
	const {scene} = useScene();
	return (
		<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', padding: 80, fontFamily: FONT}}>
			<div style={{fontSize: 70, fontWeight: 800, color: C.ink}}>[{scene.id}]</div>
			<div style={{fontSize: 44, color: C.inkSoft, textAlign: 'center', marginTop: 20}}>{scene.text}</div>
		</AbsoluteFill>
	);
};

const SceneIn: React.FC<{children: React.ReactNode}> = ({children}) => {
	const frame = useCurrentFrame();
	const t = ramp(frame, 0, 6);
	return <AbsoluteFill style={{opacity: interpolate(t, [0, 1], [0.0, 1]), scale: String(interpolate(t, [0, 1], [1.04, 1]))}}>{children}</AbsoluteFill>;
};

export type SceneMap = Record<string, React.FC>;

export const StoryShell: React.FC<{
	timeline: Timeline;
	scenes: SceneMap;
	music?: string;
	musicVolume?: number;
	background?: React.ReactNode;
	captions?: boolean;
}> = ({timeline, scenes, music, musicVolume = 0.1, background, captions = true}) => {
	const {fps, durationInFrames} = useVideoConfig();
	const allWords = useMemo(() => timeline.scenes.flatMap((s) => s.words), [timeline]);
	return (
		<TimelineCtx.Provider value={timeline}>
			<AbsoluteFill style={{background: C.paper, width: W, height: H, overflow: 'hidden'}}>
				{background ?? <Paper />}
				{timeline.scenes.map((sc) => {
					const Comp = scenes[sc.id] ?? Placeholder;
					const from = Math.round(sc.start * fps);
					const to = Math.round(sc.end * fps);
					return (
						<Sequence key={sc.id} name={sc.id} from={from} durationInFrames={Math.max(1, to - from)}>
							<SceneProvider scene={sc}>
								<SceneIn>
									<Comp />
								</SceneIn>
							</SceneProvider>
						</Sequence>
					);
				})}
				{captions ? <Captions words={allWords} /> : null}
				<Audio src={staticFile(timeline.audio)} />
				{music ? (
					<Audio
						src={staticFile(music)}
						loop
						volume={(f) =>
							musicVolume *
							interpolate(f, [0, fps * 0.5, durationInFrames - fps * 1.5, durationInFrames], [0, 1, 1, 0], {
								extrapolateLeft: 'clamp',
								extrapolateRight: 'clamp',
							})
						}
					/>
				) : null}
			</AbsoluteFill>
		</TimelineCtx.Provider>
	);
};
