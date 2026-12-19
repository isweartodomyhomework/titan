// The contracts hub: jobs, side contracts, class contracts and quests in one
// place (`GET /api/progression/hub`). Visitors see the job board. The quest
// pool (every quest that can drop) is its second view, `?view=pool`; the old
// /quests page redirects there. Filters and sort ride in the query and run
// on the API; a bare /contracts opens the player's saved view.
import type { ContractsHub } from "@hype/contracts/contracts-hub";
import {
	frontLegend,
	type LegendsHunt,
	nextLegend,
} from "@hype/contracts/legends-hunt";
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
import { LegendsBanner } from "@/components/legends/legends-banner";
import { ContractsMerchant } from "@/components/merchants/merchants";
import type { QuestsResponse } from "@/components/progression/types";
import { PageContainer } from "@/components/site/page-header";
import { apiGet } from "@/lib/api";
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
	const [hub, hunt] = await Promise.all([
		apiGet<ContractsHub>(`/api/progression/hub${qs ? `?${qs}` : ""}`),
		getLegendsHunt(),
	]);
	return (
		<>
			<ContractsMerchant />
			<ContractsHubPage
				banner={huntBanner(hunt)}
				initial={hub}
				initialView={hub.view?.filter ?? viewFromQuery(params)}
			/>
		</>
	);
}
