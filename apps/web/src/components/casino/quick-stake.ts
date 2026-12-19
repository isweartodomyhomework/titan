// Quick choices for a stake (#847): All, 50% and 10% of what the player can
// put in, chip sizes, a random pick of items up to a share of their value,
// and a random safe code nobody tried yet (#227).

/** The share buttons, smallest first. */
export const QUICK_SHARES = [
	{ label: "10%", share: 0.1 },
	{ label: "50%", share: 0.5 },
	{ label: "All", share: 1 },
] as const;

/**
 * `share` of `max` whole units, at least 1 while anything can be staked (10%
 * of 4 tickets is still a ticket), never more than `max`.
 */
export function quickShare(max: number, share: number): number {
	const whole = Math.max(0, Math.floor(max));
	if (whole === 0) {
		return 0;
	}
	return Math.min(whole, Math.max(1, Math.floor(whole * share)));
}

/** A number from 0 up to 1 (Math.random unless a test passes its own). */
type Rng = () => number;

function shuffled<T>(list: readonly T[], rng: Rng): T[] {
	const out = [...list];
	for (let i = out.length - 1; i > 0; i -= 1) {
		const j = Math.floor(rng() * (i + 1));
		const a = out[i] as T;
		out[i] = out[j] as T;
		out[j] = a;
	}
	return out;
}

/**
 * A random mix of `items` whose value stays within `share` of the value of
 * them all, at most `maxItems` items. "All" (share 1) takes everything, up to
 * the limit. Prices are in cents.
 */
export function pickByValue<T extends { price: number }>(
	items: readonly T[],
	share: number,
	maxItems?: number,
	rng: Rng = Math.random
): T[] {
	const limit = maxItems ?? items.length;
	const total = items.reduce((acc, item) => acc + item.price, 0);
	const budget = share >= 1 ? total : Math.floor(total * share);
	const picked: T[] = [];
	let sum = 0;
	for (const item of shuffled(items, rng)) {
		if (picked.length >= limit) {
			break;
		}
		if (sum + item.price <= budget) {
			picked.push(item);
			sum += item.price;
		}
	}
	return picked;
}

/** Codes run from 0000 to 9999. */
export const SAFE_CODES = 10_000;

/**
 * A random code from 0000 to 9999 that is not in `tried` (each free code
 * equally likely), or null when every code was tried.
 */
export function randomSafeCode(
	tried: ReadonlySet<number>,
	rng: Rng = Math.random
): number | null {
	const free: number[] = [];
	for (let code = 0; code < SAFE_CODES; code += 1) {
		if (!tried.has(code)) {
			free.push(code);
		}
	}
	return free[Math.floor(rng() * free.length)] ?? null;
}
