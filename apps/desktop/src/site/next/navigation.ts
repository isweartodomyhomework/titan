// `next/navigation` for the website's components drawn in the launcher
// (#677). They sit on the launcher's Feed page, which stands for the site's
// /activity; going somewhere opens that page of the site inside the launcher.
import { useHistorySearch } from "../../lib/nav-history";
import { FEED_PATH, openSitePage } from "../../lib/site-pages";

export const usePathname = () => FEED_PATH;

/** The window's own query: the feed keeps its tab there (`?tab=`). */
export const useSearchParams = () => new URLSearchParams(useHistorySearch());

const router = {
	back: () => window.history.back(),
	forward: () => window.history.forward(),
	prefetch: () => undefined,
	push: (href: string) => openSitePage(href),
	// The feed reads again through its queries; there is no server page.
	refresh: () => undefined,
	replace: (href: string) => openSitePage(href),
};

export const useRouter = () => router;
