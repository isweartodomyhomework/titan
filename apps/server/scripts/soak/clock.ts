// Shared virtual clock of the soak harness and the API child process.
//
// virtual(now) = base + offset + (realNow - base) * speed
//
// Both processes install the same function from SOAK_CLOCK_BASE /
// SOAK_CLOCK_OFFSET / SOAK_SPEED, so they agree on "now" without any IPC.
// speed = 1 with no offset is real time (no patch). The offset only ever moves
// the clock forward (whole days), so Mongo's TTL monitor, which runs on the
// real clock, never expires a document early.
// Only the GAME clock is scaled: `performance.now()` (the batch time budget,
// request timeouts) stays real, like a faster match on the same hardware.

import { isTwilight, localTime } from "../../src/services/game/economy/clock";

const RealDate = Date;
export const realNow = () => RealDate.now();

export const DAY_MS = 86_400_000;
const SOAK_REGIONS = ["US", "EU", "UK", "SEA", "AU", "BR", "RU"];

/**
 * Wall-clock XP boosts (twilight 00–08 h, Friday) are not modelled by the
 * soak's ground truth: run in a region whose local time has neither for the
 * whole run (checked every 15 min up to `horizonMs`). When no region is clear
 * now (most of a Friday), the virtual clock starts whole days later: the hour
 * of day stays, so a region that is only blocked by Friday is clear a day on.
 */
export function pickClock(
	base: number,
	horizonMs: number
): { offsetMs: number; region: string } {
	const clear = (start: number, region: string) => {
		for (let t = 0; t <= horizonMs; t += 900_000) {
			const local = localTime(new RealDate(start + t), region);
			if (isTwilight(local) || local.weekday === "Friday") {
				return false;
			}
		}
		return true;
	};
	for (let days = 0; days < 7; days += 1) {
		const region = SOAK_REGIONS.find((r) => clear(base + days * DAY_MS, r));
		if (region) {
			return { offsetMs: days * DAY_MS, region };
		}
	}
	throw new Error("no region without wall-clock XP boosts in a week");
}

export function installClock(base: number, speed: number, offsetMs = 0) {
	if (speed === 1 && offsetMs === 0) {
		return;
	}
	const virt = () => base + offsetMs + (RealDate.now() - base) * speed;
	globalThis.Date = new Proxy(RealDate, {
		construct(target, args, newTarget) {
			return args.length === 0
				? new target(virt())
				: Reflect.construct(target, args, newTarget);
		},
		get(target, prop, receiver) {
			if (prop === "now") {
				return () => Math.floor(virt());
			}
			return Reflect.get(target, prop, receiver);
		},
	});
}

export function installClockFromEnv() {
	const base = Number(process.env.SOAK_CLOCK_BASE ?? "0");
	const offset = Number(process.env.SOAK_CLOCK_OFFSET ?? "0");
	const speed = Number(process.env.SOAK_SPEED ?? "1");
	if (
		base > 0 &&
		Number.isFinite(speed) &&
		speed > 0 &&
		Number.isFinite(offset) &&
		offset >= 0
	) {
		installClock(base, speed, offset);
	}
}
