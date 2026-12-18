// Test failpoints for the #804 "no half state" proofs: the n-th call of a
// model method throws, so a write path fails after some of its steps ran
// (e.g. the second wallet ledger insert: after the debit, before the end).
// The test then checks that balances, items and statuses are unchanged.
import { spyOn } from "bun:test";

export class Failpoint extends Error {
	constructor() {
		super("failpoint");
		this.name = "Failpoint";
	}
}

export interface ArmedFailpoint {
	/** Calls seen so far (the failing one included). */
	readonly calls: number;
	restore: () => void;
}

/** Make the `nth` call (1-based) of `target[method]` throw a `Failpoint`. */
export function failOnCall<T extends object>(
	target: T,
	method: keyof T & string,
	nth = 1
): ArmedFailpoint {
	const original = target[method] as unknown as (...args: unknown[]) => unknown;
	let calls = 0;
	const spy = spyOn(target, method as never).mockImplementation(((
		...args: unknown[]
	) => {
		calls += 1;
		if (calls === nth) {
			return Promise.reject(new Failpoint());
		}
		return original.apply(target, args);
	}) as never);
	return {
		get calls() {
			return calls;
		},
		restore: () => spy.mockRestore(),
	};
}
