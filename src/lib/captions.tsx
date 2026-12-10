import React, {useMemo} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {CaptionStyle, FONT, W, usePalette} from './theme';
import {pop} from './motion';
import type {Word} from './timeline';

/**
 * Word-synced captions in four styles (pick per story/theme):
 *   karaoke    3-word pages, active word in yellow          (bottom band)
 *   story      1–3 lowercase words, hard swap, heavy stroke   (bottom band, "story channel" look)
 *   highlight  phrase at the top, spoken word in a selection box, unspoken words dim
 *   keyword    one big word at a time; numbers/names/keywords get an accent box
 */

type Page = {words: Word[]; s: number; e: number};

const cleanWord = (w: string) => w.replace(/^["“'‘(]+|[.,;:!?"”'’)…]+$/g, '').replace(/\.\.\.$/, '');

export const toPages = (words: Word[], maxWords: number, maxChars: number, pauseBreak = 0.45): Page[] => {
	const pages: Page[] = [];
	let cur: Word[] = [];
	const flush = () => {
		if (cur.length) pages.push({words: cur, s: cur[0].s, e: cur[cur.length - 1].e});
		cur = [];
	};
	words.forEach((w, i) => {
		const prev = words[i - 1];
		const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
		if (cur.length && (cur.length >= maxWords || chars > maxChars || (prev && w.s - prev.e > pauseBreak))) flush();
		cur.push(w);
		if (/[.!?:…,।]["”']?$/.test(w.w)) flush();
	});
	flush();
	return pages;
};

const usePage = (pages: Page[], hold = 0.6) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const t = frame / fps;
	const idx = pages.findIndex((p, i) => t >= p.s - 0.05 && t < Math.min((pages[i + 1]?.s ?? Infinity) - 0.05, p.e + hold));
	return {t, frame, fps, idx, page: idx >= 0 ? pages[idx] : null};
};

const STROKE = '#14121F';

const Karaoke: React.FC<{words: Word[]; y: number}> = ({words, y}) => {
	const P = usePalette();
	const pages = useMemo(() => toPages(words, 3, 16), [words]);
	const {t, frame, fps, page} = usePage(pages);
	if (!page) return null;
	const s = pop(frame, Math.round((page.s - 0.05) * fps), fps, 12);
	const size = 92;
	return (
		<div style={{position: 'absolute', top: y, left: 50, width: W - 100, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1.1, scale: String(0.85 + 0.15 * s)}}>
			{page.words.map((w, i) => {
				const active = t >= w.s - 0.03 && t < (page.words[i + 1]?.s ?? page.e + 0.6);
				return (
					<span
						key={i}
						style={{
							display: 'inline-block',
							margin: `0 ${size * 0.2}px`,
							color: active ? P.yellow : P.white,
							scale: active ? '1.08' : '1',
							WebkitTextStroke: `${size * 0.15}px ${STROKE}`,
							paintOrder: 'stroke fill',
							textShadow: `0 ${size * 0.08}px 0 ${STROKE}`,
						}}
					>
						{cleanWord(w.w)}
					</span>
				);
			})}
		</div>
	);
};

const Story: React.FC<{words: Word[]; y: number}> = ({words, y}) => {
	const pages = useMemo(() => toPages(words, 3, 14, 0.25), [words]);
	const {page} = usePage(pages);
	if (!page) return null;
	const size = 84;
	return (
		<div
			style={{
				position: 'absolute',
				top: y,
				left: 40,
				width: W - 80,
				textAlign: 'center',
				fontFamily: FONT,
				fontWeight: 800,
				fontSize: size,
				lineHeight: 1.05,
				color: '#FFFFFF',
				textTransform: 'lowercase',
				WebkitTextStroke: `${size * 0.16}px ${STROKE}`,
				paintOrder: 'stroke fill',
				textShadow: `0 ${size * 0.09}px 6px rgba(0,0,0,0.45)`,
				letterSpacing: 0.5,
			}}
		>
			{page.words.map((w) => cleanWord(w.w)).join(' ')}
		</div>
	);
};

const Highlight: React.FC<{words: Word[]; y: number}> = ({words, y}) => {
	const P = usePalette();
	const pages = useMemo(() => toPages(words, 6, 30), [words]);
	const {t, page} = usePage(pages, 0.4);
	if (!page) return null;
	const size = 64;
	const sel = '#3B6EF5';
	return (
		<div style={{position: 'absolute', top: y, left: 70, width: W - 140, textAlign: 'center', fontFamily: FONT, fontWeight: 700, fontSize: size, lineHeight: 1.25, color: P.text}}>
			{page.words.map((w, i) => {
				const spoken = t >= w.s - 0.03;
				const active = spoken && t < (page.words[i + 1]?.s ?? page.e + 0.4);
				return (
					<span
						key={i}
						style={{
							display: 'inline-block',
							margin: `0 ${size * 0.12}px`,
							padding: '0 10px',
							borderRadius: 6,
							position: 'relative',
							opacity: spoken ? 1 : 0.32,
							fontWeight: active ? 800 : 700,
							background: active ? sel : 'transparent',
							color: active ? '#FFFFFF' : undefined,
							boxShadow: active ? `0 0 0 3px ${sel}55` : undefined,
						}}
					>
						{cleanWord(w.w)}
						{active ? (
							<>
								<span style={{position: 'absolute', left: -6, top: -10, width: 10, height: 10, borderRadius: 5, background: sel, border: '2px solid #fff'}} />
								<span style={{position: 'absolute', right: -6, bottom: -10, width: 10, height: 10, borderRadius: 5, background: sel, border: '2px solid #fff'}} />
							</>
						) : null}
					</span>
				);
			})}
		</div>
	);
};

const isKeyword = (w: string, extra: Set<string>) => {
	const c = cleanWord(w);
	return /\d|₹|\$|%/.test(c) || extra.has(c.toLowerCase()) || (c.length >= 7 && /^[A-Z]/.test(c)) || /^[A-Z]{2,}$/.test(c);
};

const Keyword: React.FC<{words: Word[]; y: number; keywords: string[]}> = ({words, y, keywords}) => {
	const P = usePalette();
	const pages = useMemo(() => toPages(words, 2, 11, 0.3), [words]);
	const {frame, fps, page} = usePage(pages, 0.3);
	const extra = useMemo(() => new Set(keywords.map((k) => k.toLowerCase())), [keywords]);
	if (!page) return null;
	const size = 108;
	const s = pop(frame, Math.round((page.s - 0.04) * fps), fps, 13);
	const key = page.words.some((w) => isKeyword(w.w, extra));
	return (
		<div style={{position: 'absolute', top: y, left: 40, width: W - 80, textAlign: 'center', fontFamily: FONT, fontWeight: 800, fontSize: size, lineHeight: 1, textTransform: 'uppercase', scale: String(0.9 + 0.1 * s)}}>
			<span
				style={{
					display: 'inline-block',
					padding: key ? '12px 26px 2px' : 0,
					background: key ? P.accent : 'transparent',
					color: key ? '#14121F' : P.id === 'night' ? '#FFFFFF' : P.text,
					borderRadius: 10,
					boxShadow: key ? `0 0 0 6px ${STROKE}, 0 10px 0 6px ${STROKE}` : undefined,
					WebkitTextStroke: key ? undefined : `${size * 0.1}px ${P.id === 'paper' ? '#FFFFFF' : STROKE}`,
					paintOrder: 'stroke fill',
					rotate: key ? '-2deg' : '0deg',
				}}
			>
				{page.words.map((w) => cleanWord(w.w)).join(' ')}
			</span>
		</div>
	);
};

export const Captions: React.FC<{words: Word[]; style: CaptionStyle; keywords?: string[]; hideUntil?: number}> = ({words, style, keywords = [], hideUntil = 0}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	if (frame / fps < hideUntil) return null;
	switch (style) {
		case 'story':
			return <Story words={words} y={1330} />;
		case 'highlight':
			return <Highlight words={words} y={150} />;
		case 'keyword':
			return <Keyword words={words} y={1360} keywords={keywords} />;
		default:
			return <Karaoke words={words} y={1370} />;
	}
};

/** Where each caption style lives, so scenes can keep that zone clear. */
export const CAPTION_ZONE: Record<CaptionStyle, 'top' | 'bottom'> = {karaoke: 'bottom', story: 'bottom', highlight: 'top', keyword: 'bottom'};
