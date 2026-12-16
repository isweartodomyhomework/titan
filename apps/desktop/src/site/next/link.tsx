// `next/link` for the website's components drawn in the launcher (#677): a
// press opens the site's page inside the launcher (pages/site.tsx), where the
// launcher's session and Back work; a press with a modifier key opens it in
// the browser. The window itself never leaves the launcher.
import type { AnchorHTMLAttributes, MouseEvent, Ref } from "react";

import { openSitePage } from "../../lib/site-pages";
import { call } from "../../lib/tauri";
import { siteHref } from "../links";

type Href = string | { hash?: string; pathname?: string; search?: string };

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
	href: Href;
	prefetch?: boolean | "auto" | null;
	ref?: Ref<HTMLAnchorElement>;
	replace?: boolean;
	scroll?: boolean;
};

export const pathOf = (href: Href) =>
	typeof href === "string"
		? href
		: `${href.pathname ?? "/"}${href.search ?? ""}${href.hash ?? ""}`;

const modified = (event: MouseEvent) =>
	event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

export default function Link({
	href,
	onClick,
	prefetch: _prefetch,
	replace: _replace,
	scroll: _scroll,
	...rest
}: LinkProps) {
	const path = pathOf(href);
	const inSite = path.startsWith("/") && !path.startsWith("//");
	return (
		<a
			{...rest}
			href={inSite ? siteHref(path) : path}
			onClick={(event) => {
				onClick?.(event);
				if (!inSite || event.defaultPrevented || event.button !== 0) {
					return;
				}
				event.preventDefault();
				if (modified(event)) {
					call("open_site", { path }).catch(() => undefined);
					return;
				}
				openSitePage(path);
			}}
		/>
	);
}
