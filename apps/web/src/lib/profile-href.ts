const PROFILE = /^\/u\/(\d{17})$/;

/**
 * The steamId in a profile link (`/u/<steamId>`), for lists that carry only
 * the link. A player who does not show their profile has no link, so null.
 */
export const steamIdOfHref = (href: string | null | undefined): string | null =>
	PROFILE.exec(href ?? "")?.[1] ?? null;
