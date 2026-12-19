/** A link the player tapped in the side panel drawer. */
export interface DrawerLink {
	download: boolean;
	href: string;
	target: string;
}

/** The page the drawer is open on. */
export interface DrawerPlace {
	origin: string;
	pathname: string;
	search: string;
}

/** How the link was clicked. */
export interface DrawerClick {
	button: number;
	/** Ctrl, Cmd, Shift or Alt held: the browser opens a tab or window. */
	modified: boolean;
}

/**
 * Where the router should take the player for a tap on `link` in the side
 * panel drawer (side-panel-drawer.tsx), or null to let the browser handle it
 * (new tab, download, another site, the API, a jump within this page). The
 * drawer then swaps its own history entry for the new page, so Back from
 * there comes straight back to this page, without the drawer.
 */
export function drawerLinkHref(
	link: DrawerLink,
	here: DrawerPlace,
	click: DrawerClick
): string | null {
	if (click.button !== 0 || click.modified || link.download) {
		return null;
	}
	if (link.target !== "" && link.target !== "_self") {
		return null;
	}
	let url: URL;
	try {
		url = new URL(link.href, here.origin);
	} catch {
		return null;
	}
	if (url.origin !== here.origin || url.pathname.startsWith("/api/")) {
		return null;
	}
	const samePage = url.pathname === here.pathname && url.search === here.search;
	if (samePage && url.hash !== "") {
		return null;
	}
	return `${url.pathname}${url.search}${url.hash}`;
}
