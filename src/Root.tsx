import React from 'react';
import {Composition} from 'remotion';
import {stories} from './stories';
import {H, W} from './lib/theme';
import {StoryMeta, StoryMetaCtx} from './lib/Shell';
import type {Timeline} from './lib/timeline';

type Entry = (typeof stories)[number];
type Props = {timeline: Timeline; music?: string};

// Remotion serialises composition props, so components can't travel through them.
// Build one wrapper per story that closes over its Story component and story.json meta.
const wrappers = new Map<string, React.FC<Props>>();
const wrapperFor = (s: Entry): React.FC<Props> => {
	let w = wrappers.get(s.id);
	if (!w) {
		const Story = s.Story;
		const meta: StoryMeta = s.meta;
		w = ({timeline, music}) => (
			<StoryMetaCtx.Provider value={meta}>
				<Story timeline={timeline} music={music} />
			</StoryMetaCtx.Provider>
		);
		w.displayName = `Story(${s.id})`;
		wrappers.set(s.id, w);
	}
	return w;
};

// One composition per story folder. The list lives in src/stories/index.ts,
// which scripts/sync-stories.mjs regenerates.
export const RemotionRoot: React.FC = () => (
	<>
		{stories.map((s) => (
			<Composition
				key={s.id}
				id={s.id}
				component={wrapperFor(s) as React.FC<Record<string, unknown>>}
				durationInFrames={s.timeline.durationInFrames}
				fps={s.timeline.fps}
				width={W}
				height={H}
				defaultProps={{timeline: s.timeline, music: s.meta.music}}
			/>
		))}
	</>
);
