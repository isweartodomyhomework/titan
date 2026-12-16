"use client";

import { useEffect } from "react";

const WEB_URL_RE = /^https?:\/\//i;

/**
 * The game's MOTD panel has one window and no tabs: a link that asks for a
 * new tab (`target="_blank"`, `window.open`) opens nothing there. While the
 * page runs in the panel (`data-ingame`, @hype/contracts/ingame) such a link
 * opens in the panel itself. Mounted by the root layout only for the panel.
 */
export function IngameLinks() {
	useEffect(() => {
		const onClick = (event: MouseEvent) => {
			if (event.defaultPrevented || event.button !== 0) {
				return;
			}
			const target = event.target instanceof Element ? event.target : null;
			const link = target?.closest("a[target='_blank']");
			if (!(link instanceof HTMLAnchorElement && WEB_URL_RE.test(link.href))) {
				return;
			}
			event.preventDefault();
			window.location.assign(link.href);
		};
		const { open } = window;
		window.open = (url) => {
			const href = url ? String(url) : "";
			if (href) {
				window.location.assign(href);
			}
			return null;
		};
		document.addEventListener("click", onClick);
		return () => {
			document.removeEventListener("click", onClick);
			window.open = open;
		};
	}, []);
	return null;
}
