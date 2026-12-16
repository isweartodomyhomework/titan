import { PLUS_SUPPORT } from "@hype/contracts/plus-support";

import { useAccount, useCommand } from "../lib/queries";

/**
 * The Titan+ line under the server list (same words as the site,
 * packages/contracts plus-support.ts). Subscribers read a thank-you; nothing
 * shows until the account is known, so it never flashes the upsell.
 */
export function PlusSupport() {
	const account = useAccount();
	const openSite = useCommand("open_site");
	if (account.isPending) {
		return null;
	}
	if (account.data?.plus) {
		return (
			<p
				className="px-1 text-muted-foreground text-xs"
				data-plus-support="thanks"
			>
				{PLUS_SUPPORT.thanks}
			</p>
		);
	}
	return (
		<p
			className="px-1 text-muted-foreground text-xs"
			data-plus-support="upsell"
		>
			{PLUS_SUPPORT.lead}{" "}
			<button
				className="rounded-sm font-semibold text-foreground underline underline-offset-2 outline-none transition-colors hover:text-brand-text focus-visible:ring-2 focus-visible:ring-ring"
				onClick={() => openSite.mutate({ path: PLUS_SUPPORT.href })}
				type="button"
			>
				{PLUS_SUPPORT.cta}
			</button>{" "}
			{PLUS_SUPPORT.rest}
		</p>
	);
}
