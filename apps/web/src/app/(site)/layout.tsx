import type { SiteAlerts } from "@hype/contracts/admin";
// The provider module itself: a server component importing the sidebar
// barrel (a "use client" module) would ship every sidebar part with the shell.
import { SidebarProvider } from "@hype/ui/components/sidebar/provider";
import { cn } from "@hype/ui/lib/utils";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { SiteAlertFloat } from "@/components/admin/site-alert";
import { PresenceHeartbeat } from "@/components/core/presence-heartbeat";
import { NotifyLayer } from "@/components/notify/notify-layer";
import { SeasonalMusic } from "@/components/seasonal/music/seasonal-music";
import { SeasonalLayer } from "@/components/seasonal/seasonal-layer";
import { AppSidebar } from "@/components/site/app-sidebar";
import { BottomTabs } from "@/components/site/bottom-tabs";
import { LookSync } from "@/components/site/look-sync";
import { NavLayoutProvider } from "@/components/site/nav-layout-provider";
import { PublicFooter } from "@/components/site/public-footer";
import { SeenBadges } from "@/components/site/seen-badges";
import { MAIN_CONTENT_ID, SkipLink } from "@/components/site/skip-link";
import { SkulletShell } from "@/components/site/skullet-shell";
import { PageBackgroundLayer } from "@/components/tf2/backdrop/page-background";
import { apiGetPublicOrNull } from "@/lib/api";
import { inLauncher } from "@/lib/launcher-shell";
import { NAV_COOKIE, parseNav, RAIL_OPEN_COOKIE } from "@/lib/nav-layout";

/** Public site alerts for the first HTML (no post-hydration layout shift). */
async function loadAlerts(): Promise<SiteAlerts | null> {
	try {
		return await apiGetPublicOrNull<SiteAlerts>("/api/admin/alerts");
	} catch {
		return null; // the client query retries
	}
}

/**
 * App shell, without a frame or rules: the content column sits in the middle
 * of the window and the navigation rail (nav from src/config/nav.ts) is an
 * icon column fixed to the left edge, which opens on hover. The rail has no
 * fill, so the page gives way to it: from `md` the row holds the rail's place
 * (`rail-room`, in AppSidebar), the shell, and an empty box on the right
 * (`rail-balance`) that keeps the column in the middle of a wide window
 * (src/rail.css). The column is `--page-max` wide at most.
 * A page that wants the full width marks an element with `data-shell-wide`.
 * "Full width" in Settings (`data-full-width` on <html>, src/site-looks.css)
 * does the same for every page.
 * Phones have no header: one floating bar at the bottom (bottom-tabs.tsx),
 * whose last button opens the nav and the account as a drawer.
 * Announcements are never a strip on top of the page: a page with a right
 * column shows them there (SiteAlertRail), and everywhere else they are a
 * pill in the bottom right corner that opens a card (SiteAlertFloat).
 * `--rail-pad` is the rail's gap to the screen edge; `--shell-chrome` is the
 * height the phone bar and the screen's safe areas take, for full-height pages.
 * `--page-top` is the space above every page's first heading or panel (24px
 * on a phone, 40px from `md`). It lives here, on <main>, once: pages add no
 * top space of their own. Only a full-screen scene that fills the window
 * edge to edge opts out, with PAGE_FLUSH (components/site/page-header.tsx),
 * and keeps its own words clear of the top. A full-height page
 * subtracts `--page-top` as well as `--shell-chrome`.
 * The public reading pages (help, news, legal) end with the site footer
 * (PublicFooter); app pages do not.
 * Inside Titan Desktop (lib/launcher-shell.ts) the page comes without rail,
 * phone bar and footer: the launcher around it has the navigation.
 */
export default async function SiteLayout({
	children,
}: {
	children: ReactNode;
}) {
	const [alerts, cookieStore] = await Promise.all([loadAlerts(), cookies()]);
	const savedNav = parseNav(cookieStore.get(NAV_COOKIE)?.value);
	const launcher = inLauncher(cookieStore);
	const railKeptOpen = cookieStore.get(RAIL_OPEN_COOKIE)?.value === "1";
	return (
		<SkulletShell>
			<NavLayoutProvider saved={savedNav}>
				<SidebarProvider
					className={cn(
						"[--page-max:72rem] [--page-top:1.5rem] [--rail-pad:1rem] md:[--shell-chrome:0rem] min-[1700px]:[--rail-pad:2.5rem]",
						launcher
							? "[--composer-bottom:1rem] [--shell-chrome:0rem]"
							: "[--shell-chrome:calc(5rem+env(safe-area-inset-top)+env(safe-area-inset-bottom))] md:[--page-top:2.5rem]"
					)}
				>
					<SkipLink />
					<PageBackgroundLayer />
					{launcher ? null : <AppSidebar keptOpen={railKeptOpen} />}
					<div
						className={cn(
							"group/shell relative flex min-w-0 flex-1 flex-col",
							!launcher &&
								"pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))] md:pt-0 md:pb-0"
						)}
						data-launcher={launcher ? "" : undefined}
						data-shell=""
					>
						<div className="shell-column mx-auto flex w-full max-w-(--page-max) flex-1 flex-col has-data-shell-wide:max-w-none">
							<SiteAlertFloat initial={alerts} />
							<main
								className="flex-1 pt-(--page-top) outline-none has-data-page-flush:pt-0"
								id={MAIN_CONTENT_ID}
								tabIndex={-1}
							>
								{children}
							</main>
							{launcher ? null : <PublicFooter />}
						</div>
						<PresenceHeartbeat />
						<NotifyLayer />
						<LookSync />
						<SeenBadges />
						<SeasonalLayer />
						{/* The launcher keeps its own sound settings. */}
						{launcher ? null : <SeasonalMusic />}
					</div>
					{launcher ? null : (
						<>
							{/* As wide as the rail while there is room for both. */}
							<div
								aria-hidden="true"
								className="rail-balance hidden md:block"
							/>
							<BottomTabs />
						</>
					)}
				</SidebarProvider>
			</NavLayoutProvider>
		</SkulletShell>
	);
}
