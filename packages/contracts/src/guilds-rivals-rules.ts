// Guild rival pairing (#1207): who faces whom each week. Re-exported by
// ./guilds-rules, so imports from either path work. No imports (zod-free).

/** Rivals: the two 4-week averages may differ by at most this share. */
export const RIVAL_SCORE_BAND = 0.25;

export interface RivalCandidate {
	/** Members who earned a point last week. */
	active: number;
	/** Average weekly score of the last 4 weeks (0 without one). */
	average: number;
	id: string;
	lastRivalId?: string | null;
	/** Members now: the last tie-break between guilds with equal scores. */
	members?: number;
}

const share = (a: number, b: number): number =>
	Math.abs(a - b) / Math.max(a, b, 1);

/** How far apart two guilds are: score first, active members, then size. */
export const rivalDistance = (a: RivalCandidate, b: RivalCandidate): number =>
	share(a.average, b.average) +
	share(a.active, b.active) / 2 +
	share(a.members ?? 0, b.members ?? 0) / 4;

type Fits = (a: RivalCandidate, b: RivalCandidate) => boolean;

const fresh: Fits = (a, b) => b.id !== a.lastRivalId && a.id !== b.lastRivalId;
const fair: Fits = (a, b) =>
	fresh(a, b) && share(a.average, b.average) <= RIVAL_SCORE_BAND;
const anyone: Fits = () => true;

const strongestFirst = (a: RivalCandidate, b: RivalCandidate) =>
	b.average - a.average ||
	(b.members ?? 0) - (a.members ?? 0) ||
	a.id.localeCompare(b.id);

function closest(
	a: RivalCandidate,
	pool: readonly RivalCandidate[],
	taken: ReadonlySet<string>,
	fits: Fits
): RivalCandidate | null {
	let best: RivalCandidate | null = null;
	for (const b of pool) {
		const open = b.id !== a.id && !taken.has(b.id) && fits(a, b);
		if (open && (!best || rivalDistance(a, b) < rivalDistance(a, best))) {
			best = b;
		}
	}
	return best;
}

/**
 * Pairs every guild for the week (#1207), strongest first, in three passes:
 * the closest unpaired guild within the score band that was not its rival
 * last week; then the closest unpaired one outside the band; then, only if
 * nothing else is left, last week's rival again. An odd guild out faces the
 * closest guild that is already paired (`extra`, one way: that guild keeps
 * its own rival), from this pool or `paired` (guilds paired earlier this
 * week). Only a guild with no other guild at all is `alone`.
 */
export function pairRivals(
	candidates: readonly RivalCandidate[],
	paired: readonly RivalCandidate[] = []
): {
	alone: string[];
	extra: [string, string][];
	pairs: [string, string][];
} {
	const pool = [...candidates].sort(strongestFirst);
	const pairs: [string, string][] = [];
	const taken = new Set<string>();
	for (const fits of [fair, fresh, anyone]) {
		for (const a of pool) {
			if (taken.has(a.id)) {
				continue;
			}
			const b = closest(a, pool, taken, fits);
			if (b) {
				taken.add(a.id);
				taken.add(b.id);
				pairs.push([a.id, b.id]);
			}
		}
	}
	const others = [...pool, ...paired];
	const extra: [string, string][] = [];
	const alone: string[] = [];
	for (const a of pool.filter((c) => !taken.has(c.id))) {
		const b =
			closest(a, others, new Set(), fresh) ??
			closest(a, others, new Set(), anyone);
		if (b) {
			extra.push([a.id, b.id]);
		} else {
			alone.push(a.id);
		}
	}
	return { alone, extra, pairs };
}
