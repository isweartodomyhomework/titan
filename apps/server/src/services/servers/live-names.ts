// Each game server's own hostname from its last live report. The staff
// lists name a server by it when the registry row has no display name
// (staffPlace in ./format.ts, titantf/titan#951).
import { loadLive } from "./live-state/store";

/** Server id → hostname from the last live report ("" when none yet). */
export async function liveHostnames(): Promise<Map<string, string>> {
	const live = await loadLive();
	return new Map(
		[...live].map(([id, state]) => [id, state.hostname?.trim() ?? ""])
	);
}
