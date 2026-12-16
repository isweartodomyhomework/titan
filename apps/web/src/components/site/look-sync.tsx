"use client";

import { useTheme } from "next-themes";
import { useCallback, useEffect } from "react";

import {
	usePlayerSettings,
	useSavePlayerSettings,
} from "@/components/core/use-player-settings";
import { applyLook, readLook, useLook } from "@/hooks/use-look";
import { useMe } from "@/hooks/use-me";
import {
	type Accent,
	accentFromAccount,
	accentToAccount,
	depthFromAccount,
	type Look,
	parseAccent,
	parseDepth,
} from "@/lib/accent";
import {
	modeFromAccount,
	readAccountMode,
	rememberAccountMode,
} from "@/lib/mode";
import {
	type NavbarChoice,
	navbarFromAccount,
	navbarToAccount,
	parseNavbarValue,
	sameNavbar,
} from "@/lib/navbar";

/**
 * Picks an accent: at once in this browser, and on the account when signed in,
 * so it follows the player to every device.
 */
export function useSetAccent() {
	const { data: me } = useMe();
	const { setLook } = useLook();
	const save = useSavePlayerSettings();
	const { mutate } = save;
	const signedIn = Boolean(me);
	const setAccent = useCallback(
		(accent: Accent) => {
			setLook({ accent });
			if (signedIn) {
				mutate({ accent: accentToAccount(accent) });
			}
		},
		[mutate, setLook, signedIn]
	);
	return { pending: save.isPending, setAccent };
}

/**
 * Picks the nav colour (null: the default nav), the same way: at once in this
 * browser, and on the account when signed in.
 */
export function useSetNavbar() {
	const { data: me } = useMe();
	const { setLook } = useLook();
	const save = useSavePlayerSettings();
	const { mutate } = save;
	const signedIn = Boolean(me);
	const setNavbar = useCallback(
		(navbar: NavbarChoice | null) => {
			setLook({ navbar });
			if (signedIn) {
				mutate(navbarToAccount(navbar));
			}
		},
		[mutate, setLook, signedIn]
	);
	return { pending: save.isPending, setNavbar };
}

/** Signed in only: brings the account's look into this browser. */
function AccountLook() {
	const { data } = usePlayerSettings();
	const { setTheme } = useTheme();
	const {
		accent,
		appearance,
		fullWidth,
		navbar,
		navbarIntensity,
		navbarInverse,
	} = data?.values ?? {};
	// The Appearance mode (theme and depth) follows the account when it was
	// changed on another device. A pick made here is remembered first
	// (hooks/use-mode.ts), so its own save never comes back over this
	// browser's sun and moon toggle. The first time a browser sees the
	// account, only Classic Titan and Navy are brought in: they need the dark
	// theme to show at all, and every older mode keeps working as it did.
	useEffect(() => {
		const mode = modeFromAccount(appearance ?? "");
		if (!mode) {
			return;
		}
		const seen = readAccountMode();
		if (seen === mode.dark) {
			return;
		}
		rememberAccountMode(mode.dark);
		if (seen === null && mode.id !== "classic" && mode.id !== "navy") {
			return;
		}
		setTheme(mode.theme);
		const current = readLook();
		if (current.depth !== mode.depth) {
			applyLook({ ...current, depth: mode.depth });
		}
	}, [appearance, setTheme]);
	useEffect(() => {
		if (
			accent === undefined ||
			appearance === undefined ||
			fullWidth === undefined ||
			navbar === undefined ||
			navbarIntensity === undefined ||
			navbarInverse === undefined
		) {
			return;
		}
		const { dataset } = document.documentElement;
		const current: Look = {
			accent: parseAccent(dataset.accent),
			depth: parseDepth(dataset.depth),
			flairOthers: dataset.flairOthers !== "off",
			fullWidth: "fullWidth" in dataset,
			navDock: "navDock" in dataset,
			navbar: parseNavbarValue(dataset.navbar, "navbarInverse" in dataset),
			quiet: "quiet" in dataset,
		};
		// Quiet, the docked menu and the flair switch are not on the account
		// yet: this browser's choice stays.
		const next: Look = {
			accent: accentFromAccount(accent),
			depth:
				depthFromAccount(modeFromAccount(appearance)?.dark ?? 0) ??
				current.depth,
			flairOthers: current.flairOthers,
			fullWidth,
			navDock: current.navDock,
			navbar: navbarFromAccount({ navbar, navbarIntensity, navbarInverse }),
			quiet: current.quiet,
		};
		if (
			next.accent !== current.accent ||
			next.fullWidth !== current.fullWidth ||
			next.depth !== current.depth ||
			!sameNavbar(next.navbar, current.navbar)
		) {
			applyLook(next);
		}
	}, [accent, appearance, fullWidth, navbar, navbarIntensity, navbarInverse]);
	return null;
}

/**
 * Keeps this browser's look in step with the account. It runs when the
 * account's values arrive or change, with the saves still in flight counted
 * in, so a pick made here stays, and goes back when its save is refused.
 */
export function LookSync() {
	const { data: me } = useMe();
	return me ? <AccountLook /> : null;
}
