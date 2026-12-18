"use client";

import { cn } from "@hype/ui/lib/utils";

import { isActivePath, type NavChild } from "@/config/nav";

import { IntentLink } from "./intent-link";
import { FOCUS, ICON_BOX, type Mode, order } from "./nav-row";

/** The page under a child that is open, if any. */
const openPage = (child: NavChild, pathname: string) =>
	(child.pages ?? []).find((page) => isActivePath(pathname, page.href));

/**
 * One page link. `open`: it or a page under it is open (bold); `current`:
 * it is the page itself (aria-current). `nested`: a page under a page.
 */
function ChildLink({
	child,
	current,
	index,
	mode,
	nested,
	onNavigate,
	open,
}: {
	child: NavChild;
	current: boolean;
	index: number;
	mode: Mode;
	nested: boolean;
	onNavigate?: () => void;
	open: boolean;
}) {
	const tone = open
		? "font-semibold text-foreground"
		: "text-muted-foreground hover:text-foreground";
	if (mode === "rail") {
		// A dot per page under the section's icon; the names fade in beside them.
		// A page under a page gets a smaller dot and a step in.
		return (
			<IntentLink
				aria-current={current ? "page" : undefined}
				className={cn(
					"rail-row transition-colors",
					nested ? "h-7 text-[13px]" : "h-8 text-sm",
					FOCUS,
					tone
				)}
				href={child.href}
				onClick={onNavigate}
				style={order(index + 1)}
				title={child.title}
			>
				<span className={ICON_BOX}>
					<span
						aria-hidden="true"
						className={cn(
							"rounded-full",
							nested && (open ? "size-1.5" : "size-1"),
							!nested && (open ? "size-2" : "size-1.5"),
							open ? "bg-foreground" : "bg-foreground/25"
						)}
					/>
				</span>
				<span className={cn("rail-label", nested && "pl-3")}>
					{child.title}
				</span>
			</IntentLink>
		);
	}
	return (
		<IntentLink
			aria-current={current ? "page" : undefined}
			className={cn(
				"block truncate rounded-full px-3 transition-colors hover:bg-muted",
				nested ? "py-1 text-[13px]" : "py-1.5 text-sm",
				FOCUS,
				tone
			)}
			href={child.href}
			onClick={onNavigate}
		>
			{child.title}
		</IntentLink>
	);
}

/**
 * A rail row's pages, under it while one of them is open. A page with pages
 * of its own (Stats, Events) lists them under it while one of them is open.
 * `items` and their pages are the ones this viewer may see.
 */
export function Children({
	index,
	items,
	mode,
	onNavigate,
	pathname,
}: {
	index: number;
	items: NavChild[];
	mode: Mode;
	onNavigate?: () => void;
	pathname: string;
}) {
	const rail = mode === "rail";
	return (
		<ul className={rail ? "pb-1.5" : "mt-0.5 mb-1.5 ml-10 space-y-px"}>
			{items.map((child) => {
				const below = openPage(child, pathname);
				const self = isActivePath(pathname, child.href);
				const pages = child.pages ?? [];
				return (
					<li key={child.href}>
						<ChildLink
							child={child}
							current={self && !below}
							index={index}
							mode={mode}
							nested={false}
							onNavigate={onNavigate}
							open={self || Boolean(below)}
						/>
						{(self || below) && pages.length > 0 ? (
							<ul className={rail ? undefined : "ml-3 space-y-px"}>
								{pages.map((page) => (
									<li key={page.href}>
										<ChildLink
											child={page}
											current={page === below}
											index={index}
											mode={mode}
											nested
											onNavigate={onNavigate}
											open={page === below}
										/>
									</li>
								))}
							</ul>
						) : null}
					</li>
				);
			})}
		</ul>
	);
}
