// Time-zone helpers for posting slots ("11:00" in Asia/Kolkata → UTC instants).

/** Offset (ms) of `tz` at the given instant. */
const tzOffset = (date, tz) => {
	const dtf = new Intl.DateTimeFormat('en-US', {timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'});
	const p = Object.fromEntries(dtf.formatToParts(date).map((x) => [x.type, x.value]));
	const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
	return asUtc - date.getTime();
};

/** Local wall time in tz → epoch ms. */
export const zonedToUtc = (ymd, hm, tz) => {
	const [y, m, d] = ymd.split('-').map(Number);
	const [hh, mm] = hm.split(':').map(Number);
	const guess = Date.UTC(y, m - 1, d, hh, mm);
	const off = tzOffset(new Date(guess), tz);
	const t = guess - off;
	const off2 = tzOffset(new Date(t), tz);
	return off2 === off ? t : guess - off2;
};

/** Y-M-D of an instant in tz. */
export const ymdIn = (ms, tz) => new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(ms));
export const hmIn = (ms, tz) => new Intl.DateTimeFormat('en-GB', {timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'}).format(new Date(ms));

/** Next free slot ≥ now + minLeadMs. `taken` = list of epoch ms already used (±40 min counts as taken). */
export const nextSlot = ({slots = ['11:00', '19:00'], tz = 'Asia/Kolkata', taken = [], minLeadMs = 20 * 60000, now = Date.now()}) => {
	const sorted = [...slots].filter((s) => /^\d{1,2}:\d{2}$/.test(s)).sort();
	if (!sorted.length) return now + minLeadMs;
	for (let day = 0; day < 60; day++) {
		const ymd = ymdIn(now + day * 86400000, tz);
		for (const s of sorted) {
			const t = zonedToUtc(ymd, s.padStart(5, '0'), tz);
			if (t < now + minLeadMs) continue;
			if (taken.some((x) => Math.abs(x - t) < 40 * 60000)) continue;
			return t;
		}
	}
	return now + minLeadMs;
};
