import type { CommunityOverview } from "@hype/contracts/challenges";
import type { RaidsResponse } from "@hype/contracts/events";

import { PageContainer } from "@/components/site/page-header";
import { ENV } from "@/env";
import { apiGet, apiGetPublic } from "@/lib/api";
import { TF_CLASSES, type TfClass } from "@/lib/class-avatar";
import { getLegendsHunt } from "@/lib/legends-hunt";

import { COMMUNITY_PATH, RAIDS_PATH } from "./play/live-now-model";
import { ServerLobby } from "./server-lobby";
import type { BrowserResponse } from "./types";

/** A class for the figure of a first visit, new on every page load. */
const stockClass = (): TfClass =>
	TF_CLASSES[Math.floor(Math.random() * TF_CLASSES.length)] ?? "soldier";

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
	try {
		return await fn();
	} catch {
		return null;
	}
}

/**
 * Shared body of /servers and /servers/<region>: the one Play page, a stage
 * with you and PLAY, the server list, parties and the launcher
 * (play/play-view.tsx). It has no tabs.
 */
export async function ServersPage({
	region,
	connect,
}: {
	region: string;
	connect?: string;
}) {
	// The live cards on top (legend, raid, goal) paint from this first read,
	// then poll on their own (play/live-now.tsx).
	const [initial, hunt, raids, community] = await Promise.all([
		safe(() =>
			apiGet<BrowserResponse>("/api/servers", region ? { region } : undefined)
		),
		safe(getLegendsHunt),
		safe(() => apiGetPublic<RaidsResponse>(RAIDS_PATH, {}, { revalidate: 30 })),
		safe(() =>
			apiGetPublic<CommunityOverview>(COMMUNITY_PATH, {}, { revalidate: 30 })
		),
	]);
	return (
		<PageContainer className="max-w-7xl">
			<ServerLobby
				connect={connect}
				initial={initial}
				live={{ community, hunt, raids }}
				// The 3D figure needs the converted models, served where
				// TF2_ASSETS_DIR points at them; elsewhere the class picture
				// stands in and three.js is never loaded.
				live3d={Boolean(ENV.TF2_ASSETS_DIR)}
				region={region}
				stockClass={stockClass()}
			/>
		</PageContainer>
	);
}
