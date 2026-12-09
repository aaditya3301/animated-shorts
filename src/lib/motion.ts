import {Easing, interpolate, spring} from 'remotion';

export const EASE_OUT = Easing.bezier(0.16, 1, 0.3, 1);
export const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** 0 -> 1 spring that starts at frame `at`. Overshoots a little: good for pops. */
export const pop = (frame: number, at: number, fps: number, damping = 11) =>
	spring({frame: frame - at, fps, config: {damping, stiffness: 170, mass: 0.7}});

/** 0 -> 1 spring with no overshoot. */
export const smooth = (frame: number, at: number, fps: number) =>
	spring({frame: frame - at, fps, config: {damping: 200}});

/** Linear-eased 0 -> 1 between two frames. */
export const ramp = (frame: number, from: number, to: number, easing = EASE_OUT) =>
	interpolate(frame, [from, Math.max(from + 1, to)], [0, 1], {...clamp, easing});

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Small idle wobble, deterministic. */
export const wobble = (frame: number, amp = 3, speed = 0.12, phase = 0) =>
	Math.sin(frame * speed + phase) * amp;

/** Decaying screen-shake offset after a hit at frame `at`. */
export const shake = (frame: number, at: number, strength = 18, len = 14) => {
	const t = frame - at;
	if (t < 0 || t > len) return {x: 0, y: 0};
	const k = (1 - t / len) * strength;
	return {x: Math.sin(t * 2.7) * k, y: Math.cos(t * 3.3) * k * 0.6};
};
