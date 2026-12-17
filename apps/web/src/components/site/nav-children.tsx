"use client";

import { cn } from "@hype/ui/lib/utils";

import { isActivePath, type NavChild } from "@/config/nav";

import { IntentLink } from "./intent-link";
import { FOCUS, ICON_BOX, type Mode, order } from "./nav-row";

/** A rail row's pages, under it while one of them is open. */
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
	if (mode === "rail") {
		// A dot per page under the section's icon; the names fade in beside them.
		return (
			<ul className="pb-1.5">
				{items.map((child) => {
					const active = isActivePath(pathname, child.href);
					return (
						<li key={child.href}>
							<IntentLink
								aria-current={active ? "page" : undefined}
								className={cn(
									"rail-row h-8 text-sm transition-colors",
									FOCUS,
									active
										? "font-semibold text-foreground"
										: "text-muted-foreground hover:text-foreground"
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
											active
												? "size-2 bg-foreground"
												: "size-1.5 bg-foreground/25"
										)}
									/>
								</span>
								<span className="rail-label">{child.title}</span>
							</IntentLink>
						</li>
					);
				})}
			</ul>
		);
	}
	return (
		<ul className="mt-0.5 mb-1.5 ml-10 space-y-px">
			{items.map((child) => {
				const active = isActivePath(pathname, child.href);
				return (
					<li key={child.href}>
						<IntentLink
							aria-current={active ? "page" : undefined}
							className={cn(
								"block truncate rounded-full px-3 py-1.5 text-sm transition-colors hover:bg-muted",
								FOCUS,
								active
									? "font-semibold text-foreground"
									: "text-muted-foreground hover:text-foreground"
							)}
							href={child.href}
							onClick={onNavigate}
						>
							{child.title}
						</IntentLink>
					</li>
				);
			})}
		</ul>
	);
}
