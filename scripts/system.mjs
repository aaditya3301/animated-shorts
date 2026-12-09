// Environment checks shared by `npm run setup` and the app's Settings page.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, loadConfig, pythonBin} from './config.mjs';

const tryRun = (cmd, args) => {
	try {
		const r = spawnSync(cmd, args, {encoding: 'utf8', timeout: 15000, windowsHide: true, shell: false});
		if (r.error || r.status !== 0) return null;
		return (r.stdout || r.stderr || '').trim();
	} catch {
		return null;
	}
};

/** Resolve the Claude Code CLI to something spawnable without a shell (Windows uses a .cmd shim). */
export const resolveClaude = (bin = loadConfig().claude?.bin || 'claude') => {
	if (process.platform !== 'win32' || bin.toLowerCase().endsWith('.exe')) return bin;
	const dirs = (process.env.PATH || '').split(path.delimiter);
	for (const d of dirs) {
		const shim = path.join(d, `${bin}.cmd`);
		if (!fs.existsSync(shim)) continue;
		const m = fs.readFileSync(shim, 'utf8').match(/"%dp0%\\([^"]+?\.exe)"/i);
		if (m) {
			const exe = path.join(d, m[1]);
			if (fs.existsSync(exe)) return exe;
		}
	}
	const exe = dirs.map((d) => path.join(d, `${bin}.exe`)).find((p) => fs.existsSync(p));
	return exe || bin;
};

export const findSystemPython = () => {
	const candidates = process.platform === 'win32' ? [['py', ['-3']], ['python', []], ['python3', []]] : [['python3', []], ['python', []]];
	for (const [cmd, pre] of candidates) {
		const v = tryRun(cmd, [...pre, '-c', 'import sys;print("%d.%d"%sys.version_info[:2])']);
		if (v && /^3\.(1[0-9]|[2-9][0-9])$/.test(v)) return {cmd, pre, version: v};
	}
	return null;
};

const resolvePath = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));

export const MODEL_FILES = {
	kokoro: [
		{file: 'models/kokoro-v1.0.onnx', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx'},
		{file: 'models/voices-v1.0.bin', url: 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin'},
	],
	whisperBaseEn: {file: 'models/ggml-base.en.bin', url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin'},
};

/** Returns [{id, label, ok, required, detail, fix}] */
export const checks = () => {
	const cfg = loadConfig();
	const out = [];
	const add = (id, label, ok, required, detail, fix) => out.push({id, label, ok: !!ok, required, detail, fix});

	const nodeMajor = Number(process.versions.node.split('.')[0]);
	add('node', 'Node.js ≥ 20', nodeMajor >= 20, true, `v${process.versions.node}`, 'Install Node.js 20+ from nodejs.org');

	add('deps', 'npm packages', fs.existsSync(path.join(ROOT, 'node_modules/remotion')), true, 'node_modules', 'npm install');

	const venv = fs.existsSync(pythonBin());
	add('python', 'Python virtualenv', venv, true, venv ? '.venv' : 'missing', 'npm run setup');

	const kok = MODEL_FILES.kokoro.every((m) => fs.existsSync(path.join(ROOT, m.file)));
	add('kokoro', 'Kokoro voice model', kok, true, 'models/kokoro-v1.0.onnx', 'npm run setup');

	const ff = tryRun('ffmpeg', ['-version']);
	add('ffmpeg', 'ffmpeg', ff, true, ff ? ff.split('\n')[0].slice(0, 60) : 'not on PATH', process.platform === 'win32' ? 'winget install Gyan.FFmpeg' : process.platform === 'darwin' ? 'brew install ffmpeg' : 'sudo apt install ffmpeg');

	const sfx = fs.existsSync(path.join(ROOT, 'public/sfx/pop.wav'));
	add('sounds', 'Sound effects + music', sfx, true, 'public/sfx', 'npm run sounds');

	const claudeBin = resolveClaude(cfg.claude?.bin);
	const cv = tryRun(claudeBin, ['--version']);
	add('claude', 'Claude Code CLI', cv, true, cv || 'not found', 'npm install -g @anthropic-ai/claude-code, then run `claude` once to log in');

	const wb = cfg.whisper?.bin || 'whisper-cli';
	const wbOk = fs.existsSync(resolvePath(wb)) || !!tryRun(wb, ['--help']);
	const wmOk = fs.existsSync(resolvePath(cfg.whisper?.model || ''));
	add('whisper', 'whisper.cpp (optional, exact caption timing)', wbOk && wmOk, false, !wbOk ? 'whisper-cli not found' : !wmOk ? 'model file missing' : 'ok', 'Install whisper.cpp and set whisper.bin / whisper.model in Settings');

	const rs = fs.existsSync(path.join(ROOT, '.claude/skills/remotion-best-practices/SKILL.md'));
	add('remotion-skills', 'Remotion agent skills (optional)', rs, false, rs ? '.claude/skills' : 'not installed', 'npx skills add remotion-dev/skills');
	return out;
};
