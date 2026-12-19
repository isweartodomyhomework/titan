// Filters and sorting of the contracts hub (`GET /api/progression/hub?...`)
// and the view each player last used (the HubView model). The rules are in
// `@hype/contracts/contracts-hub-filter`, shared with the page.
import type { ContractsHub } from "@hype/contracts/contracts-hub";
import { applyHubView } from "@hype/contracts/contracts-hub-filter";
import {
	type HubView,
	type QueryInput,
	viewFromQuery,
	viewToQuery,
} from "@hype/contracts/contracts-hub-view";
import { HubViewModel, mongoose } from "@hype/db";

import { SELL_GEM_CREDIT_CENTS } from "../../commerce/constants";

const userObjectId = (userId: string) => new mongoose.Types.ObjectId(userId);

/** The view the player saved last; the default view when there is none. */
export async function readSavedView(userId: string): Promise<HubView> {
	const row = await HubViewModel.findOne(
		{ userId: userObjectId(userId) },
		{ query: 1 }
	).lean<{ query?: string }>();
	return viewFromQuery(new URLSearchParams(row?.query ?? ""));
}

/** Saves the view (normalised: the same view always stores the same text). */
export async function saveView(
	userId: string,
	view: HubView,
	now = new Date()
): Promise<HubView> {
	const query = viewToQuery(view);
	await HubViewModel.updateOne(
		{ userId: userObjectId(userId) },
		{ $set: { query, updatedAt: now } },
		{ upsert: true }
	);
	return viewFromQuery(new URLSearchParams(query));
}

/**
 * The view a hub read asks for: the URL's, or with `use=saved` (the page
 * opened without filters) the one saved on the account.
 */
export async function requestedView(
	userId: string | null,
	query: QueryInput
): Promise<HubView> {
	const saved =
		userId !== null &&
		(query instanceof URLSearchParams ? query.get("use") : query.use) ===
			"saved";
	return saved ? await readSavedView(userId) : viewFromQuery(query);
}

/** The hub with the view applied: matching ids in order and chip counts. */
export function withView(hub: ContractsHub, view: HubView): ContractsHub {
	const result = applyHubView(hub.contracts, view, Date.parse(hub.now), {
		gemCents: SELL_GEM_CREDIT_CENTS,
	});
	return { ...hub, view: { ...result, filter: view } };
}
