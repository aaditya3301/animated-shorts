import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame} from 'remotion';
import {usePalette} from './theme';

/**
 * 2D camera for a scene. Wrap scene content in it:
 *
 *   <Camera keys={[{at: 0, zoom: 1}, {at: cue('rule'), zoom: 1.3, x: 540, y: 520}]} kicks={[cue('BOOM')]}>
 *     ...
 *   </Camera>
 *
 * - `x, y` is the focus point (canvas px) the zoom happens around.
 * - Every hold creeps (slow push-in) so the frame is never static; `creep` is zoom per frame.
 * - Moves glide with smootherstep over `dur` frames (default 18), starting `lead` frames before `at`.
 * - `kicks` add a short shake + zoom bump on impacts.
 */
export type CamKey = {at: number; zoom?: number; x?: number; y?: number; rot?: number; dur?: number};

const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

const camAt = (keys: CamKey[], frame: number) => {
	const sorted = [...keys].sort((a, b) => a.at - b.at);
	let cur = {zoom: 1, x: 540, y: 820, rot: 0};
	for (const k of sorted) {
		const lead = 4;
		const start = k.at - lead;
		if (frame < start) break;
		const t = smoother(Math.min(1, (frame - start) / Math.max(1, k.dur ?? 18)));
		const target = {zoom: k.zoom ?? cur.zoom, x: k.x ?? cur.x, y: k.y ?? cur.y, rot: k.rot ?? cur.rot};
		cur = {
			zoom: cur.zoom + (target.zoom - cur.zoom) * t,
			x: cur.x + (target.x - cur.x) * t,
			y: cur.y + (target.y - cur.y) * t,
			rot: cur.rot + (target.rot - cur.rot) * t,
		};
	}
	return cur;
};

export const Camera: React.FC<{
	keys?: CamKey[];
	creep?: number;
	kicks?: number[];
	children: React.ReactNode;
}> = ({keys = [], creep = 0.0007, kicks = [], children}) => {
	const frame = useCurrentFrame();
	const c = camAt(keys, frame);
	// creep is capped (±6%) so content near the edges never gets pushed out of frame
	let zoom = c.zoom * (1 + Math.max(-0.06, Math.min(0.06, creep * frame)));
	let dx = 0;
	let dy = 0;
	let rot = c.rot;
	for (const k of kicks) {
		const t = frame - k;
		if (t >= 0 && t < 9) {
			const d = 1 - t / 9;
			zoom *= 1 + 0.045 * d;
			dx += Math.sin(t * 2.9) * 16 * d;
			dy += Math.cos(t * 3.7) * 11 * d;
			rot += Math.sin(t * 2.2) * 1.2 * d;
		}
	}
	return (
		<AbsoluteFill
			style={{
				transformOrigin: `${c.x}px ${c.y}px`,
				transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(${zoom})`,
			}}
		>
			{children}
		</AbsoluteFill>
	);
};

/** Full-frame white (or accent) flash for `len` frames starting at `at`. */
export const Flash: React.FC<{at: number; len?: number; color?: string; strength?: number}> = ({at, len = 4, color, strength = 0.85}) => {
	const frame = useCurrentFrame();
	const P = usePalette();
	if (frame < at || frame > at + len) return null;
	const o = interpolate(frame, [at, at + 1, at + len], [0, strength, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	return <AbsoluteFill style={{background: color ?? (P.id === 'night' ? '#FFE3CC' : '#FFFFFF'), opacity: o, pointerEvents: 'none'}} />;
};
