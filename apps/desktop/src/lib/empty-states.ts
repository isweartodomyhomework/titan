/** Page copy that depends on how much there is to show (pure, unit tested). */

export const NO_PACKS =
	"No content packs yet. New packs show up here when they're released.";

/** The Servers table's empty row: no servers at all, or none match the filter. */
export function serversEmptyText({
	region,
	total,
}: {
	region: string;
	total: number;
}) {
	if (region === "favorites") {
		return "Star a server to add it to favourites and the tray menu.";
	}
	return total === 0
		? "No servers are online right now."
		: "No servers match your search.";
}
