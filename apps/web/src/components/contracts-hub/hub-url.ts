// The hub's filters and sort live in the URL (`/contracts?kind=job&sort=reward`,
// format in `@hype/contracts/contracts-hub-view`), so a filtered view can be
// shared and survives a reload. Unknown values drop out; old `?show=` links
// still open the view they meant.
import {
	DEFAULT_VIEW,
	type HubView,
	viewToQuery,
} from "@hype/contracts/contracts-hub-view";

export {
	DEFAULT_VIEW,
	hasViewParams,
	isDefaultView,
	viewFromQuery,
	viewToQuery,
} from "@hype/contracts/contracts-hub-view";

/** The page URL of a view; the default view is the bare `/contracts`. */
export function viewHref(view: HubView): string {
	const qs = viewToQuery(view);
	return qs ? `/contracts?${qs}` : "/contracts";
}

/** The view with only these fields changed from the default. */
export const viewOf = (over: Partial<HubView>): HubView => ({
	...DEFAULT_VIEW,
	...over,
});
