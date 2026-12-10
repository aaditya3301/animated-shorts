// Tiny JSON file store under data/ (git-ignored). Atomic writes.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from '../../scripts/config.mjs';

export const DATA = process.env.SHORTS_DATA_DIR || path.join(ROOT, 'data'); // the env override is for tests

export const readJson = (file, fallback = null) => {
	try {
		return JSON.parse(fs.readFileSync(file, 'utf8'));
	} catch {
		return fallback;
	}
};

export const writeJson = (file, value) => {
	fs.mkdirSync(path.dirname(file), {recursive: true});
	const tmp = `${file}.${process.pid}.tmp`;
	fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
	fs.renameSync(tmp, file);
	return value;
};

export const dataFile = (...parts) => path.join(DATA, ...parts);
export const newId = (n = 8) => crypto.randomBytes(n).toString('base64url').replace(/[-_]/g, '').slice(0, n).toLowerCase();

/** A JSON array collection stored in one file, e.g. data/ideas.json */
export const collection = (name) => {
	const file = dataFile(`${name}.json`);
	const all = () => readJson(file, []);
	const save = (list) => writeJson(file, list);
	return {
		all,
		get: (id) => all().find((x) => x.id === id) || null,
		insert: (item) => {
			const list = all();
			const it = {id: newId(), createdAt: Date.now(), ...item};
			list.push(it);
			save(list);
			return it;
		},
		update: (id, patch) => {
			const list = all();
			const i = list.findIndex((x) => x.id === id);
			if (i < 0) return null;
			list[i] = {...list[i], ...(typeof patch === 'function' ? patch(list[i]) : patch), updatedAt: Date.now()};
			save(list);
			return list[i];
		},
		remove: (id) => save(all().filter((x) => x.id !== id)),
		replaceAll: save,
	};
};
