/** A random number from 0 up to 1, from a seeded generator */
export type Rnd = () => number;

/** A small seeded generator, so one seed always plays the same way */
export function mulberry32(seed: number): Rnd {
	let a = seed;
	return () => {
		// biome-ignore-start lint/suspicious/noBitwiseOperators: mulberry32 is 32 bit integer math
		a = (a + 0x6d_2b_79_f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
		return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
		// biome-ignore-end lint/suspicious/noBitwiseOperators: mulberry32 is 32 bit integer math
	};
}

export const clamp = (value: number, low: number, high: number) =>
	Math.min(high, Math.max(low, value));
