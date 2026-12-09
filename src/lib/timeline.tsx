import React, {createContext, useContext} from 'react';
import {useVideoConfig} from 'remotion';

export type Word = {w: string; s: number; e: number};
export type SceneTiming = {
	id: string;
	start: number;
	voiceStart: number;
	end: number;
	text: string;
	words: Word[];
};
export type Timeline = {
	slug: string;
	title: string;
	fps: number;
	duration: number;
	durationInFrames: number;
	audio: string;
	scenes: SceneTiming[];
};

export const TimelineCtx = createContext<Timeline | null>(null);
export const SceneCtx = createContext<SceneTiming | null>(null);

export const useTimeline = () => {
	const t = useContext(TimelineCtx);
	if (!t) throw new Error('useTimeline() outside a story');
	return t;
};

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/**
 * Inside a scene: frame numbers (relative to the scene start) for spoken words.
 *
 *   const {cue, cueEnd, len} = useScene();
 *   cue('cup')      -> frame where "cup." starts
 *   cue('opened', 1)-> second "opened"
 *   cue(3)          -> 4th word of the scene
 *   cueEnd('cup')   -> frame where it ends
 */
export const useScene = () => {
	const scene = useContext(SceneCtx);
	if (!scene) throw new Error('useScene() outside a scene');
	const {fps} = useVideoConfig();

	const find = (needle: string | number, nth = 0): Word => {
		if (typeof needle === 'number') {
			const w = scene.words[Math.min(needle, scene.words.length - 1)];
			if (!w) throw new Error(`scene ${scene.id} has no words`);
			return w;
		}
		const n = norm(needle);
		const hits = scene.words.filter((w) => norm(w.w) === n);
		const loose = hits.length ? hits : scene.words.filter((w) => norm(w.w).startsWith(n));
		const w = loose[Math.min(nth, loose.length - 1)];
		if (!w) throw new Error(`scene "${scene.id}": no word "${needle}" in: ${scene.text}`);
		return w;
	};
	const toFrame = (sec: number) => Math.round((sec - scene.start) * fps);

	return {
		scene,
		fps,
		len: Math.round((scene.end - scene.start) * fps),
		voiceAt: toFrame(scene.voiceStart),
		cue: (needle: string | number, nth = 0) => toFrame(find(needle, nth).s),
		cueEnd: (needle: string | number, nth = 0) => toFrame(find(needle, nth).e),
	};
};

export const SceneProvider: React.FC<{scene: SceneTiming; children: React.ReactNode}> = ({
	scene,
	children,
}) => <SceneCtx.Provider value={scene}>{children}</SceneCtx.Provider>;
