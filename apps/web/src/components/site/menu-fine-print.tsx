"use client";

import { linkTargetProps, opensNewTab } from "@hype/contracts/own-site";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
} from "@hype/ui/components/dropdown-menu";
import { ArrowUpRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Fragment, type ReactElement, type ReactNode } from "react";

import { SnowFooterToggle } from "@/components/seasonal/snow-footer-toggle";
import { isNavVisible } from "@/config/nav";
import { menuFootLinks } from "@/config/site-links";
import { useFlags } from "@/hooks/use-flags";
import { FOLLOW_LINKS } from "@/lib/api-down-copy";

import { BuildStamp } from "./build-stamp";
import { PlusSupportLine } from "./plus-support-line";

type Viewer = { role?: string | null } | null;

interface FootLink {
	external: boolean;
	href: string;
	title: string;
}

/**
 * The old footer's links that no submenu has, then Discord and the Steam
 * group. Only what this viewer may open shows, as in the submenus.
 */
function useFootLinks(viewer: Viewer): FootLink[] {
	const flags = useFlags();
	return [
		...menuFootLinks.filter((link) => isNavVisible(link, viewer, flags)),
		...FOLLOW_LINKS.map((link) => ({
			external: true,
			href: link.href,
			title: link.label,
		})),
	];
}

/** Our pages load in this tab; a third party (Discord, Steam) opens a new one. */
function anchor(
	link: FootLink,
	props: {
		children?: ReactNode;
		className?: string;
		onNavigate?: () => void;
	} = {}
): ReactElement {
	if (link.external) {
		return (
			<a
				className={props.className}
				href={link.href}
				onClick={props.onNavigate}
				{...linkTargetProps(link.href)}
			>
				{props.children}
			</a>
		);
	}
	return (
		<Link
			className={props.className}
			href={link.href as Route}
			onClick={props.onNavigate}
			prefetch={false}
		>
			{props.children}
		</Link>
	);
}

function NewTabMark({ link }: { link: FootLink }) {
	if (!(link.external && opensNewTab(link.href))) {
		return null;
	}
	return (
		<>
			<ArrowUpRightIcon aria-hidden="true" className="size-3 opacity-70" />
			<span className="sr-only">(opens in a new tab)</span>
		</>
	);
}

/** The Titan+ line, the owner line and the build the site runs. */
function FinePrint() {
	const year = new Date().getFullYear();
	return (
		<>
			<PlusSupportLine />
			<p>© {year} Titan · Not affiliated with Valve Corporation or Steam.</p>
			<p className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<BuildStamp />
				<SnowFooterToggle />
			</p>
		</>
	);
}

const MENU_LINK =
	"cursor-pointer gap-1 rounded-md px-1.5 py-0.5 text-muted-foreground text-xs";

/**
 * The foot of a desktop dropdown (the account menu, "Explore" signed out):
 * what the site footer held before #759. The links are menu items, so the
 * arrow keys reach them like every other row.
 */
export function MenuFinePrint({ viewer }: { viewer: Viewer }) {
	const links = useFootLinks(viewer);
	return (
		<div
			className="flex flex-col gap-1.5 px-1.5 pt-0.5 pb-1.5 text-muted-foreground text-xs"
			data-menu-fine-print=""
		>
			<DropdownMenuGroup
				aria-label="More from titan.tf"
				className="-mx-1.5 flex flex-wrap"
			>
				{links.map((link) => (
					<DropdownMenuItem
						className={MENU_LINK}
						key={link.href}
						render={anchor(link)}
					>
						{link.title}
						<NewTabMark link={link} />
					</DropdownMenuItem>
				))}
			</DropdownMenuGroup>
			<FinePrint />
		</div>
	);
}

const SHEET_LINK =
	"inline-flex h-9 items-center gap-1 rounded-full bg-muted/70 px-3 font-medium text-[13px] text-foreground/80 outline-none hover:bg-foreground/[0.08] focus-visible:ring-2 focus-visible:ring-ring active:bg-foreground/[0.08]";

/**
 * The same at the end of the phone drawers (the account sheet, "Explore"):
 * the links as chips a thumb can hit, then the small print.
 */
export function SheetFinePrint({
	onNavigate,
	viewer,
}: {
	/** Closes the drawer when a page is picked. */
	onNavigate: () => void;
	viewer: Viewer;
}) {
	const links = useFootLinks(viewer);
	return (
		<div
			className="flex flex-col gap-2 px-1 pt-1 text-muted-foreground text-xs"
			data-menu-fine-print=""
		>
			<nav aria-label="More from titan.tf" className="flex flex-wrap gap-1.5">
				{links.map((link) => (
					<Fragment key={link.href}>
						{anchor(link, {
							children: (
								<>
									{link.title}
									<NewTabMark link={link} />
								</>
							),
							className: SHEET_LINK,
							onNavigate,
						})}
					</Fragment>
				))}
			</nav>
			<FinePrint />
		</div>
	);
}
