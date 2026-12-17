"use client";

import { useSearchParams } from "next/navigation";
import { useMe } from "@/hooks/use-me";
import { platform } from "@/lib/platform";
import { type FeedTab, feedTab, tabHref, tabsFor } from "./feed-tabs";
import { useViewerGuild } from "./guild-feed";

/**
 * The home feed's tab, kept in the address (`?tab=`): a reload, Back and a
 * copied link open the same one. `ready` is false until it is known whether
 * the viewer is signed in, which decides the first tab.
 */
export function useFeedTab() {
	const asked = useSearchParams().get("tab");
	const me = useMe();
	const signedIn = Boolean(me.data);
	const guild = useViewerGuild();
	const viewer = {
		guild: guild === undefined ? undefined : guild !== null,
		signedIn,
	};
	const tab = feedTab(asked, viewer);
	return {
		/** Signed in and in no guild. */
		guildless: guild === null,
		ready: me.data !== undefined || me.isError,
		setTab: (next: FeedTab) => {
			if (next !== tab) {
				platform().pushUrl(tabHref(window.location.href, next, signedIn));
			}
		},
		signedIn,
		tab,
		tabs: tabsFor({ guild: viewer.guild || tab === "guild", signedIn }),
	};
}
