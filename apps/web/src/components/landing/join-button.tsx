import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { profileHref } from "@/components/core/user-chip";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";

import type { LandingViewer } from "./landing-reads";

/** The cream pill on the Titan-red bands (the hero and the last call). */
const ON_TITAN =
	"h-12 gap-2.5 rounded-full bg-[var(--tl-on-titan)] px-6 font-bold text-[15px] text-[var(--tl-titan)] hover:bg-[var(--tl-on-titan)]/85";

/**
 * The landing's main button. A visitor signs in with Steam; a signed-in
 * player (the landing at /about) gets one of their own pages instead: their
 * profile (`to="profile"`, the feed while the account has no Steam ID) or
 * their feed at `/`.
 */
export function JoinButton({
	to,
	viewer,
}: {
	to: "profile" | "feed";
	viewer: LandingViewer | null;
}) {
	if (!viewer) {
		return <SteamSignInButton callbackURL="/" className={ON_TITAN} size="lg" />;
	}
	const steamId = to === "profile" ? viewer.steamId : null;
	// No ternary of routes here: a conditional between two typed routes is a
	// union too complex for the typed-routes check (TS2590).
	let href = "/" as Route;
	if (steamId) {
		href = profileHref(steamId);
	}
	return (
		<Link className={cn(buttonVariants({ size: "lg" }), ON_TITAN)} href={href}>
			{steamId ? "Open your profile" : "Back to your feed"}
			<ArrowRightIcon aria-hidden="true" className="size-4" />
		</Link>
	);
}
