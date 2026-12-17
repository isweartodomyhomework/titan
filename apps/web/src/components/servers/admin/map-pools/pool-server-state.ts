import {
	type MapPoolSummary,
	POOL_READ_MINUTES,
	type PoolServer,
} from "@hype/contracts/staff-map-pools";

import type { Tone } from "@/components/admin/kit/status-pill";

/** Where a server stands with its pool, as a pill. */
export function serverState(
	server: PoolServer,
	pool: Pick<MapPoolSummary, "id" | "revision"> | undefined
): { label: string; tone: Tone } {
	if (!pool || server.poolId !== pool.id) {
		return { label: "Own rotation file", tone: "neutral" };
	}
	if (server.readRevision === null) {
		return { label: "Not read yet", tone: "wait" };
	}
	if (server.readRevision < pool.revision) {
		return {
			label: `Has version ${server.readRevision} of ${pool.revision}`,
			tone: "wait",
		};
	}
	return { label: "Up to date", tone: "good" };
}

/** What a save of the server list does, for the confirmation. */
export function assignText(on: number, off: number): string {
	const parts = [
		on > 0
			? `${on === 1 ? "1 server starts" : `${on} servers start`} to use this pool.`
			: "",
		off > 0
			? `${off === 1 ? "1 server goes" : `${off} servers go`} back to ${off === 1 ? "its" : "their"} own rotation file.`
			: "",
		`A running server reads the change within ${POOL_READ_MINUTES} minutes. The map being played is not cut short.`,
	];
	return parts.filter(Boolean).join(" ");
}
