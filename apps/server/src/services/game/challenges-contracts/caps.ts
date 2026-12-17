// Plausibility caps of the progress counters (ARCHITECTURE.md §9.3 item 5):
// `challenge:*`, `community:*` and `contract:*` deltas may not exceed
// `perMinute × window minutes + burst`, where the cap depends on the law
// module (`progressCap`: count vs magnitude class, or the code's own rate cap
// for `play_time` / `distance` / `distance_air`). Over-limit deltas are
// clamped and the event is audited `clamped`.
import { LawModuleModel, type mongoose } from "@hype/db";
import { isObjectIdString } from "@hype/db/lib/text";
import { type ProgressCap, progressCap } from "@hype/game-contract";
import type { CounterWindow, EventCtx } from "../core/registry";

/** Longest counter window credited (the plugin flushes every 10–30 s). */
const MAX_WINDOW_SECONDS = 15 * 60;

/** Allowed delta for a module over the counter window. */
export function allowedDelta(
	module: string,
	window: { from: Date; to: Date },
	cap: ProgressCap = progressCap(module)
): number {
	const seconds = Math.min(
		MAX_WINDOW_SECONDS,
		Math.max(0, (window.to.getTime() - window.from.getTime()) / 1000)
	);
	return Math.floor(cap.perMinute * (seconds / 60) + cap.burst);
}

/**
 * Clamp `delta` to the window cap and to the session-cumulative allowance
 * (one burst per session, never per event); marks the event clamped when it
 * had to.
 */
export function clampDelta(
	ctx: EventCtx,
	key: string,
	delta: number,
	module: string,
	window: CounterWindow,
	cap: ProgressCap = progressCap(module)
): number {
	let allowed = Math.min(delta, allowedDelta(module, window, cap));
	if (window.allow) {
		allowed = window.allow(key, allowed, cap.perMinute, cap.burst);
	}
	if (delta <= allowed) {
		return delta;
	}
	ctx.audit({ clamped: true, clampedKeys: [key] });
	return allowed;
}

/** LAW module codes by id (one query per counter batch). */
export async function moduleCodes(
	ids: readonly (mongoose.Types.ObjectId | null | undefined)[],
	session?: mongoose.ClientSession
): Promise<Map<string, string>> {
	const wanted = [
		...new Set(ids.filter((i) => i !== null && i !== undefined).map(String)),
	];
	if (wanted.length === 0) {
		return new Map();
	}
	const rows = await LawModuleModel.find(
		{ _id: { $in: wanted } },
		{ code: 1 },
		session ? { session } : {}
	).lean();
	return new Map(rows.map((r) => [String(r._id), r.code]));
}

export const isObjectId = (value: string | undefined): value is string =>
	value !== undefined && isObjectIdString(value);

export const unix = (d: Date | null | undefined): number =>
	d ? Math.floor(d.getTime() / 1000) : 0;
