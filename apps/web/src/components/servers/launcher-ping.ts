import type { LauncherPings } from "@/lib/launcher-pings";
import { gradePing } from "@/lib/ping/grade";

import type { RowPing } from "./browser-model";

/**
 * A reading Titan Launcher made (#942). Only a number counts: a server that
 * did not answer the launcher falls back to the browser's own reading.
 */
export function launcherPing(
	launcher: LauncherPings | null,
	address: string
): RowPing | null {
	const ms = launcher?.servers[address];
	if (!launcher || typeof ms !== "number") {
		return null;
	}
	return {
		at: launcher.at,
		grade: gradePing(ms),
		jitter: 0,
		launcher: true,
		ms,
		refreshing: false,
		state: "ok",
	};
}
