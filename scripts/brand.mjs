// Channel brand kit: profile picture (800x800) and banner (2048x1152), as PNG.
//   npm run brand -- "My Channel" [--tagline "..."] [--theme paper|mint|night] [--left ravi] [--right meera]
// Writes out/brand/<slug>/logo.png, banner.png and preview.png (logo cropped round, banner safe area marked).
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {renderStill, selectComposition} from '@remotion/renderer';
import {ROOT} from './config.mjs';

const args = process.argv.slice(2);
const flag = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const name = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!name) {
	console.error('usage: npm run brand -- "Channel Name" [--tagline "..."] [--theme paper|mint|night] [--left ravi] [--right meera]');
	process.exit(1);
}
const inputProps = {
	name: name.slice(0, 40),
	tagline: flag('tagline', 'Tiny animated stories · a new Short every day').slice(0, 70),
	theme: flag('theme', 'paper'),
	left: flag('left', 'ravi'),
	right: flag('right', 'meera'),
};
const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'channel';
const outDir = path.join(ROOT, 'out', 'brand', slug);
fs.mkdirSync(outDir, {recursive: true});

const serveUrl = await bundle({entryPoint: path.join(ROOT, 'src/index.ts')});
for (const [id, file] of [['brand-logo', 'logo.png'], ['brand-banner', 'banner.png']]) {
	const composition = await selectComposition({serveUrl, id, inputProps});
	const output = path.join(outDir, file);
	await renderStill({serveUrl, composition, inputProps, output, frame: 20});
	console.log(`${id} -> ${path.relative(ROOT, output)}`);
}

// Preview for checking: avatar as platforms show it (round, 120 px) and the banner with its safe area.
const preview = path.join(outDir, 'preview.png');
execFileSync(
	'ffmpeg',
	[
		'-v', 'error', '-y',
		'-i', path.join(outDir, 'banner.png'),
		'-i', path.join(outDir, 'logo.png'),
		'-filter_complex',
		"[0:v]drawbox=x=406:y=407:w=1235:h=338:color=red@0.9:t=4,scale=1024:-1[b];" +
			"[1:v]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(hypot(X-400,Y-400),400),255,0)',scale=120:120[l1];" +
			"[1:v]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='if(lt(hypot(X-400,Y-400),400),255,0)',scale=48:48[l2];" +
			"color=c=0xE9E9E9:s=1024x180[bg];[bg][l1]overlay=x=40:y=30[t];[t][l2]overlay=x=200:y=66[t2];[b][t2]vstack=inputs=2[out]",
		'-map', '[out]', '-frames:v', '1', preview,
	],
	{stdio: 'inherit'},
);
console.log(`preview -> ${path.relative(ROOT, preview)}`);
