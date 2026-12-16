// The site's address for the website's components drawn in the launcher
// (#677): links people copy and hover. Settings has the real one (a dev build
// may point at another site); until it has loaded, the public one.
const TRAILING_SLASHES = /\/+$/u;

let origin = "https://titan.tf";

export const siteOrigin = () => origin;

export function setSiteOrigin(next: string) {
	origin = next.replace(TRAILING_SLASHES, "");
}

export const siteHref = (path: string) => `${origin}${path}`;
