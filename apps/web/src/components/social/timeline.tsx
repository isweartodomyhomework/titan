import type { AdventState } from "@hype/contracts/advent";
import { ArrowRightIcon, RssIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { BirthdayBand } from "@/components/birthday/birthday-band";
import { Num } from "@/components/core/num";
import { OpenSection } from "@/components/core/open-section";
import type { HomeResponse } from "@/components/core/types";
import { LegendsBanner } from "@/components/legends/legends-banner";
import { SeasonalSeparator } from "@/components/seasonal/seasonal-separator";
import type { BrowserResponse } from "@/components/servers/types";
import { PageHeader } from "@/components/site/page-header";
import { ActivityFeed } from "@/components/social/feed";
import { feedTab, TAB_SCOPE } from "@/components/social/feed-tabs";
import type { FeedPage, HomePanel } from "@/components/social/types";
import { AdventBand } from "@/components/xmas/advent/advent-band";
import { apiGet, apiGetOrNull } from "@/lib/api";
import { getLegendsHunt } from "@/lib/legends-hunt";
import { getMe } from "@/lib/session";
import {
	SantaRailCard,
	SeasonRailCard,
	TitlesBoardCard,
} from "./home-cards-lazy";
import { HomeRail, LiveDot, liveTotals } from "./home-rail";

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
	try {
		return await fn();
	} catch {
		return null;
	}
}

/**
 * The timeline: public feed in the middle column, live servers / news /
 * community numbers in the right column (from `xl`). `/` (signed in) and
 * `/activity` share it, both titled Home. Signed-out visitors of `/` get the
 * landing page instead (components/landing); `/activity` is their way to the feed.
 */
export async function Timeline({
	tab,
	variant,
}: {
	/** `?tab=` of the address: the feed's tab to start with. */
	tab?: unknown;
	variant: "home" | "activity";
}) {
	const me = await getMe();
	const scope =
		TAB_SCOPE[feedTab(tab, { guild: undefined, signedIn: Boolean(me) })];
	const [home, initial, panel, servers, advent, hunt] = await Promise.all([
		apiGetOrNull<HomeResponse>("/api/core/home"),
		safe(() => apiGet<FeedPage>("/api/social/feed", { limit: 25, scope })),
		safe(() => apiGet<HomePanel>("/api/social/home")),
		safe(() => apiGet<BrowserResponse>("/api/servers")),
		safe(() => apiGet<AdventState>("/api/advent")),
		getLegendsHunt(),
	]);
	// The request's clock, for the hunt strip's "wakes in".
	const nowMs = Date.now();
	const totals = liveTotals(servers);

	const heading = (
		<PageHeader
			actions={
				<a
					className="inline-flex items-center gap-1.5 self-center rounded-full px-3 py-1 font-semibold text-muted-foreground text-sm outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
					href="/api/social/rss/activity"
				>
					<RssIcon aria-hidden="true" className="size-4" /> RSS
				</a>
			}
			className="px-4 pb-3"
			title="Home"
		/>
	);

	return (
		<div className="flex md:px-2" data-quiet-narrow="">
			<div className="relative min-w-0 flex-1">
				{variant === "home" ? (
					// The string starts after the title, so no bulb hangs on "Home",
					// and hangs from the top of the window, above the page gap.
					<SeasonalSeparator
						className="left-48 hidden lg:block"
						drift={false}
						edge="top"
						pageTop
					/>
				) : null}
				{heading}
				{home?.viewer?.needsSetup ? (
					<Link
						className="group mx-4 mb-2 flex items-center justify-between gap-3 rounded-2xl bg-brand/10 px-4 py-3 outline-none transition-colors hover:bg-brand/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
						href={"/setup" as Route}
					>
						<span>
							<span className="block font-bold text-[15px]">
								Welcome to the new site
							</span>
							<span className="block text-muted-foreground text-sm">
								Take a quick tour of what changed and set up your profile.
							</span>
						</span>
						<span className="inline-flex shrink-0 items-center gap-1 font-bold text-brand-text text-sm">
							Get started
							<ArrowRightIcon
								aria-hidden="true"
								className="size-4 transition-transform group-hover:translate-x-0.5"
							/>
						</span>
					</Link>
				) : null}
				{variant === "home" ? (
					<BirthdayBand
						birthdays={home?.birthdays}
						viewer={
							me && home?.viewer
								? {
										birthday: home.viewer.birthday,
										name: me.profile?.name || me.user.name,
										steamId: me.user.steamId,
									}
								: null
						}
					/>
				) : null}
				{/* The right column is hidden below xl: keep the major update's
				    banner and the advent calendar's row here. The quiet look has
				    no right column: they show on wide screens too. */}
				<div className="mx-4 mb-2 space-y-2 xl:hidden" data-quiet-show="">
					<LegendsBanner hunt={hunt} nowMs={nowMs} />
					<AdventBand state={advent} />
				</div>
				{/* The right column is hidden below xl: keep its headline here,
				    while the server list is open. */}
				<OpenSection href="/servers">
					<Link
						className="mx-4 mb-1 flex items-center gap-2.5 rounded-full bg-muted/60 px-4 py-2.5 text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset xl:hidden"
						// The quiet look has no right column: this line shows on wide screens too.
						data-quiet-flat=""
						data-quiet-show=""
						href="/servers"
					>
						<LiveDot />
						<span className="min-w-0 flex-1 truncate">
							<span className="font-bold">
								<Num value={totals.players} /> playing
							</span>{" "}
							<span className="text-muted-foreground">
								on <Num value={totals.servers} /> servers right now
							</span>
						</span>
						<ArrowRightIcon
							aria-hidden="true"
							className="size-4 text-muted-foreground"
						/>
					</Link>
				</OpenSection>
				{/* The right column's season, Secret Santa and Titles cards, short,
				    in the page flow. */}
				<SeasonRailCard
					className="mx-4 mb-2 xl:hidden"
					compact
					signedIn={Boolean(me)}
				/>
				<SantaRailCard className="mx-4 mb-2 xl:hidden" compact />
				{variant === "home" ? (
					<TitlesBoardCard className="mx-4 mb-2 xl:hidden" compact />
				) : null}
				<ActivityFeed
					initial={initial ?? undefined}
					initialScope={scope}
					showComposer
					showScope
				/>
			</div>
			<aside className="hidden w-[380px] shrink-0 xl:block" data-side-panel="">
				<div className="sticky top-(--page-top) max-h-[calc(100svh-var(--page-top))] overflow-y-auto overscroll-contain pr-1.5 pl-5 [scrollbar-gutter:stable]">
					<HomeRail
						advent={advent}
						announcements={variant}
						home={home}
						hunt={hunt}
						nowMs={nowMs}
						panel={panel}
						servers={servers}
						signedIn={Boolean(me)}
					/>
				</div>
			</aside>
		</div>
	);
}
