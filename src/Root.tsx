import React from 'react';
import {Composition} from 'remotion';
import {stories} from './stories';
import {H, W} from './lib/theme';

// One composition per story folder. The list lives in src/stories/index.ts,
// which scripts/sync-stories.mjs regenerates.
export const RemotionRoot: React.FC = () => (
	<>
		{stories.map((s) => (
			<Composition
				key={s.id}
				id={s.id}
				component={s.Story}
				durationInFrames={s.timeline.durationInFrames}
				fps={s.timeline.fps}
				width={W}
				height={H}
				defaultProps={{timeline: s.timeline, music: s.music}}
			/>
		))}
	</>
);
