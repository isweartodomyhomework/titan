// The contracts hub: jobs, side contracts, class contracts and quests in one
// place (`GET /api/progression/hub`). Visitors see the job board. The quest
// pool (every quest that can drop) is its second view, `?view=pool`; the old
// /quests page redirects there. Filters and sort ride in the query and run
// on the API; a bare /contracts opens the player's saved view. Side quests
// running on the game servers (#865) show over the board.
import type { ContractsHub } from "@hype/contracts/contracts-hub";
import {
	frontLegend,
	type LegendsHunt,
	nextLegend,
} from "@hype/contracts/legends-hunt";
import type { RunningSideQuests } from "@hype/contracts/sidequests";
import type { Metadata } from "next";

import { ContractsHeader } from "@/components/contracts-hub/contracts-header";
import { ContractsHubPage } from "@/components/contracts-hub/contracts-hub-page";
import {
	hasViewParams,
	viewFromQuery,
	viewToQuery,
} from "@/components/contracts-hub/hub-url";
import { LegendsContractCard } from "@/components/contracts-hub/legends-contract-card";
import { QuestPool } from "@/components/contracts-hub/quest-pool";
import { SideQuestsStrip } from "@/components/contracts-hub/side-quests-strip";
import { LegendsBanner } from "@/components/legends/legends-banner";
import { ContractsMerchant } from "@/components/merchants/merchants";
import type { QuestsResponse } from "@/components/progression/types";
import { PageContainer } from "@/components/site/page-header";
import { apiGet, apiGetPublic } from "@/lib/api";
import { getLegendsHunt } from "@/lib/legends-hunt";
import {
	type PageSearchParams,
	paramOf,
	searchQueryOf,
} from "@/lib/search-query";

interface Props {
	searchParams: Promise<PageSearchParams>;
}

const isPool = (params: PageSearchParams) => paramOf(params, "view") === "pool";

/**
 * The legend hunt over the board while it is on: its community contract
 * card while a legend is awake or next, else (all beaten or got away) its
 * strip to the update page.
 */
function huntBanner(hunt: LegendsHunt | null) {
	if (!hunt) {
		return null;
	}
	if (frontLegend(hunt.legends) ?? nextLegend(hunt.legends)) {
		return <LegendsContractCard className="mb-5" hunt={hunt} />;
	}
	return <LegendsBanner className="mb-5" hunt={hunt} nowMs={Date.now()} />;
}

/** Side quests running on the servers; a failed read hides the strip. */
async function runningSideQuests(): Promise<RunningSideQuests | null> {
	try {
		return await apiGetPublic<RunningSideQuests>(
			"/api/progression/sidequests",
			{},
			{ revalidate: 15 }
		);
	} catch {
		return null;
	}
}

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	return isPool(await searchParams)
		? {
				description: "Every quest that can drop while you play on Titan.",
				title: "Quest pool",
			}
		: {
				description:
					"Your jobs, side contracts, class contracts and quests: time left, progress and rewards, claimed right here.",
				title: "Contracts",
			};
}

export default async function ContractsPage({ searchParams }: Props) {
	const params = await searchParams;
	if (isPool(params)) {
		const quests = await apiGet<QuestsResponse>("/api/progression/quests");
		return (
			<PageContainer>
				<ContractsHeader view="pool" />
				<QuestPool query={searchQueryOf(params)} quests={quests} />
			</PageContainer>
		);
	}
	const qs = hasViewParams(params)
		? viewToQuery(viewFromQuery(params))
		: "use=saved";
	const [hub, hunt, sideQuests] = await Promise.all([
		apiGet<ContractsHub>(`/api/progression/hub${qs ? `?${qs}` : ""}`),
		getLegendsHunt(),
		runningSideQuests(),
	]);
	return (
		<>
			<ContractsMerchant />
			<ContractsHubPage
				banner={
					<>
						{huntBanner(hunt)}
						<SideQuestsStrip className="mb-5" data={sideQuests} />
					</>
				}
				initial={hub}
				initialView={hub.view?.filter ?? viewFromQuery(params)}
			/>
		</>
	);
}
