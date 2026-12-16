/**
 * Steam stores one avatar URL per user: `<hash>_full.jpg` (184 px). Chips and
 * lists show avatars at 16-40 px, so they request the 64 px `_medium.jpg`
 * variant of the same hash (sharp on 2x screens, ~10x fewer bytes). Other URLs
 * (Discord, demo/placeholder avatars) are returned unchanged.
 *
 * A player who never set a Steam picture has Steam's grey question mark. That
 * one is dropped, so the player gets our TF2 class silhouette instead.
 */
const STEAM_FULL_AVATAR =
	/^(https:\/\/avatars\.(?:akamai\.|cloudflare\.)?steamstatic\.com\/[0-9a-f]+)_full\.jpg$/i;

const STEAM_DEFAULT_AVATAR =
	/\/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb(?:_medium|_full)?\.jpg$/i;

export function smallAvatar(
	src: string | null | undefined
): string | undefined {
	if (!src || STEAM_DEFAULT_AVATAR.test(src)) {
		return;
	}
	return src.replace(STEAM_FULL_AVATAR, "$1_medium.jpg");
}

/**
 * The avatar for a picture drawn `px` CSS pixels wide. Up to 32 px the 64 px
 * `_medium.jpg` is sharp on a 2x screen; anything larger (post authors,
 * profile headers, hover cards) keeps the 184 px `_full.jpg`, since the
 * medium one went soft there (audit B21, titan#537).
 */
export function avatarAt(
	src: string | null | undefined,
	px: number
): string | undefined {
	if (px <= 32) {
		return smallAvatar(src);
	}
	if (!src || STEAM_DEFAULT_AVATAR.test(src)) {
		return;
	}
	return src;
}

const AVATAR_SIZE_PX = { default: 32, lg: 40, sm: 24 } as const;
const SIZE_CLASS = /(?:^|[\s:])size-(\d+(?:\.\d+)?)(?=\s|$)/g;

/**
 * How wide an `<Avatar>` is drawn at its largest: the biggest `size-N` in
 * its class names (Tailwind, 4 px a step), else its `size` prop.
 */
export function avatarPx(
	size: keyof typeof AVATAR_SIZE_PX = "default",
	className?: string
): number {
	let px = 0;
	for (const m of className?.matchAll(SIZE_CLASS) ?? []) {
		px = Math.max(px, Number(m[1]) * 4);
	}
	return px || AVATAR_SIZE_PX[size];
}

/** `avatarAt` for an `<Avatar>` with this `size` prop and class names. */
export const avatarFor = (
	src: string | null | undefined,
	size?: keyof typeof AVATAR_SIZE_PX,
	className?: string
) => avatarAt(src, avatarPx(size, className));
