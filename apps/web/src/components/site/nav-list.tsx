"use client";

import { linkTargetProps, opensNewTab } from "@hype/contracts/own-site";
import { cn } from "@hype/ui/lib/utils";
import {
	ChevronDownIcon,
	CircleEllipsisIcon,
	ExternalLinkIcon,
	HouseIcon,
	SearchIcon,
	SlidersHorizontalIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import { MAIN_TABS } from "@/config/main-tabs";
import {
	isActivePath,
	isInSection,
	isNavVisible,
	moreNavGroups,
	type NavEntry,
} from "@/config/nav";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { openCustomise } from "@/hooks/use-nav-layout";
import { usePrimaryNav } from "@/hooks/use-primary-nav";

import { CommandMenu } from "./command-menu";
import { IntentLink } from "./intent-link";
import { Children } from "./nav-children";
import { NavFlyout } from "./nav-flyout";
import { FOCUS, ICON_BOX, label, type Mode, order, RowIcon } from "./nav-row";
import { NewBadge } from "./new-badge";

/**
 * The closed rail has no room for the word "New": a dot on the row's icon,
 * which gives way to the word beside the label as the rail opens.
 */
const newDot = (item: NavEntry) =>
	!item.external && item.newBadge ? (
		<NewBadge
			className="rail-closed-only absolute -top-1 -right-1.5"
			id={item.newBadge}
			look="dot"
		/>
	) : undefined;

/** The word "New" after a row's label, while its section is new. */
const newWord = (item: NavEntry, rail: boolean) =>
	!item.external && item.newBadge ? (
		<NewBadge
			className={rail ? "rail-label ml-2.5" : "-ml-1.5"}
			id={item.newBadge}
		/>
	) : null;

/** The outside-link icon, only on third-party addresses (ours stay in the tab). */
function OutsideMark({ href, rail }: { href: string; rail: boolean }) {
	return opensNewTab(href) ? (
		<ExternalLinkIcon
			aria-hidden="true"
			className={cn(
				"size-3.5 opacity-60",
				rail ? "rail-label ml-2" : "ml-auto"
			)}
		/>
	) : null;
}

function Row({
	index,
	item,
	mode,
	onNavigate,
	pathname,
	small = false,
	viewer,
}: {
	index: number;
	item: NavEntry;
	mode: Mode;
	onNavigate?: () => void;
	pathname: string;
	small?: boolean;
	viewer: { role?: string | null } | null;
}) {
	const flags = useFlags();
	const rail = mode === "rail";
	let rowClass: string;
	if (rail) {
		rowClass = cn(
			"rail-row",
			FOCUS,
			small ? "h-9 text-[15px]" : "h-12 text-[19px] leading-6"
		);
	} else {
		rowClass = cn(
			"group flex items-center rounded-full transition-colors hover:bg-muted",
			FOCUS,
			small
				? "gap-3.5 px-3 py-2 text-[15px]"
				: "gap-4 p-3 text-[19px] leading-6"
		);
	}
	const icon = (active: boolean) => {
		const glyph = (
			<RowIcon
				active={active}
				icon={item.icon}
				mark={rail ? newDot(item) : undefined}
				small={small}
			/>
		);
		return rail ? <span className={ICON_BOX}>{glyph}</span> : glyph;
	};
	if (item.external) {
		return (
			<li>
				<a
					className={rowClass}
					href={item.href}
					onClick={onNavigate}
					style={rail ? order(index) : undefined}
					title={item.title}
					{...linkTargetProps(item.href)}
				>
					{icon(false)}
					<span className={label(mode)}>{item.title}</span>
					<OutsideMark href={item.href} rail={rail} />
				</a>
			</li>
		);
	}
	const visible = (child: { href: string }) =>
		isNavVisible(child, viewer, flags);
	const children = (item.children ?? [])
		.filter(visible)
		.map((child) =>
			child.pages ? { ...child, pages: child.pages.filter(visible) } : child
		);
	const inSection = isInSection(item, pathname, viewer, flags);
	const exact = pathname === item.href;
	// A rail row with pages under it shows them as a flyout too (#893); the
	// phone drawer lists them under the open section as before.
	const flyout = rail && children.length > 0;
	const link = (
		<IntentLink
			aria-current={exact ? "page" : undefined}
			className={cn(
				rowClass,
				inSection && "font-bold",
				inSection && !rail && "bg-muted",
				// The open row ends before the flyout's arrow.
				flyout && "max-w-[13.25rem] [[data-quiet]_&]:max-w-[calc(100%-2.25rem)]"
			)}
			data-active={inSection || undefined}
			href={item.href}
			onClick={onNavigate}
			style={rail ? order(index) : undefined}
			title={item.title}
		>
			{icon(inSection)}
			<span className={label(mode)}>{item.title}</span>
			{newWord(item, rail)}
		</IntentLink>
	);
	return (
		<li>
			{flyout ? (
				<NavFlyout
					href={item.href}
					items={children}
					onNavigate={onNavigate}
					title={item.title}
				>
					{link}
				</NavFlyout>
			) : (
				link
			)}
			{inSection && children.length > 0 ? (
				<Children
					index={index}
					items={children}
					mode={mode}
					onNavigate={onNavigate}
					pathname={pathname}
				/>
			) : null}
		</li>
	);
}

/** Home's row: the feed signed in, the landing signed out. */
const HOME: NavEntry = { href: "/", icon: HouseIcon, title: "Home" };

/**
 * The site navigation: Home, Search, the main tabs (Community, Market), then
 * one short list of rows with no section names (#742). The bell sits beside
 * the account button (rail-account.tsx) and every other page lives in the
 * account menu ("Explore" signed out); "More" only shows while the catalog
 * still leaves pages for it. Its links are always in the document (hidden
 * while closed), so crawlers still reach every page.
 */
export function NavList({
	mode,
	onMoreChange,
	onNavigate,
}: {
	mode: Mode;
	/** The viewer opened or closed "More" in the rail. */
	onMoreChange?: (open: boolean) => void;
	onNavigate?: () => void;
}) {
	const pathname = usePathname();
	const { data: me } = useMe();
	const viewer = me?.user ?? null;
	const flags = useFlags();
	const moreId = useId();

	const inMore = moreNavGroups.some((group) =>
		group.items.some(
			(item) =>
				!item.external &&
				(isActivePath(pathname, item.href) ||
					(item.children ?? []).some((c) => isActivePath(pathname, c.href)))
		)
	);
	const [toggled, setToggled] = useState<boolean | null>(null);
	const moreOpen = mode === "drawer" || (toggled ?? inMore);
	// In the player's own order, without the rows they hid (Customise).
	const nav = usePrimaryNav();
	const primary = nav.shown.flatMap((id) => nav.item(id) ?? []);
	const more = moreNavGroups
		.map((group) => ({
			...group,
			items: group.items.filter((item) => isNavVisible(item, viewer, flags)),
		}))
		.filter((group) => group.items.length > 0);
	// Home, Search and the main tabs come first, so the rows after them move on.
	const place = (index: number) => index + 2 + MAIN_TABS.length;
	// "More" and what it holds come in after the first-level rows.
	const after = place(primary.length);

	// Home, then Search right under it, as on the phone bar (Jia Wei, 1 Dec
	// 2026, titan#545). The logo leads home too.
	const home = (
		<Row
			index={0}
			item={HOME}
			mode={mode}
			onNavigate={onNavigate}
			pathname={pathname}
			viewer={viewer}
		/>
	);
	// The rail's search is the ⌘K row; the drawer links to the search page,
	// like the Search tab of the phone bar.
	const search =
		mode === "rail" ? (
			<li style={order(1)}>
				<CommandMenu variant="rail" />
			</li>
		) : (
			<Row
				index={1}
				item={{ href: "/search", icon: SearchIcon, title: "Search" }}
				mode={mode}
				onNavigate={onNavigate}
				pathname={pathname}
				viewer={viewer}
			/>
		);

	return (
		<nav aria-label="Main" className="flex flex-col">
			<ul className="space-y-0.5">
				{home}
				{search}
				{MAIN_TABS.map((tab, index) => (
					<Row
						index={index + 2}
						item={tab}
						key={tab.href}
						mode={mode}
						onNavigate={onNavigate}
						pathname={pathname}
						viewer={viewer}
					/>
				))}
				{primary.map((item, index) => (
					<Row
						index={place(index)}
						item={item}
						key={item.href}
						mode={mode}
						onNavigate={onNavigate}
						pathname={pathname}
						viewer={viewer}
					/>
				))}
				{mode === "drawer" ? (
					<li>
						<button
							className={cn(
								"flex w-full items-center gap-4 rounded-full p-3 text-left text-[19px] text-muted-foreground leading-6 transition-colors hover:bg-muted",
								FOCUS
							)}
							onClick={() => {
								onNavigate?.();
								openCustomise();
							}}
							type="button"
						>
							<SlidersHorizontalIcon
								aria-hidden="true"
								className="size-6 shrink-0"
								strokeWidth={1.8}
							/>
							<span className="truncate">Customise menu</span>
						</button>
					</li>
				) : null}
				{mode === "rail" && more.length > 0 ? (
					<li>
						<button
							aria-controls={moreId}
							aria-expanded={moreOpen}
							className={cn(
								"rail-row h-12 text-[19px] leading-6",
								FOCUS,
								inMore && "font-bold"
							)}
							onClick={() => {
								setToggled(!moreOpen);
								onMoreChange?.(!moreOpen);
							}}
							style={order(after)}
							title="More"
							type="button"
						>
							<span className={ICON_BOX}>
								<RowIcon active={inMore} icon={CircleEllipsisIcon} />
							</span>
							<span className="rail-label flex items-center gap-2">
								More
								<ChevronDownIcon
									aria-hidden="true"
									className={cn(
										"size-4 text-muted-foreground transition-transform",
										moreOpen && "rotate-180"
									)}
								/>
							</span>
						</button>
					</li>
				) : null}
			</ul>
			<div className="pb-2" hidden={!moreOpen} id={moreId}>
				{more.map((group, groupIndex) => {
					const { items } = group;
					// One step per group, not per row: a long list must not trail in.
					const at = after + 1 + groupIndex;
					return (
						<section key={group.title}>
							{/* In the closed rail the heading keeps its room: the gap it
							    leaves is what sets the groups of icons apart. */}
							<h2
								className={cn(
									"pt-4 pb-1 font-bold font-display text-[13px] text-muted-foreground uppercase tracking-[0.1em]",
									mode === "rail" ? "rail-label px-3.5" : "px-4"
								)}
								style={mode === "rail" ? order(at) : undefined}
							>
								{group.title}
							</h2>
							<ul className="space-y-px">
								{items.map((item) => (
									<Row
										index={at}
										item={item}
										key={item.href}
										mode={mode}
										onNavigate={onNavigate}
										pathname={pathname}
										small
										viewer={viewer}
									/>
								))}
							</ul>
						</section>
					);
				})}
			</div>
		</nav>
	);
}
