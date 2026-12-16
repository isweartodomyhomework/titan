import type { Route } from "next";
import Link from "next/link";

import { Panel } from "../parts";
import type { ActivityEntry } from "../types";
import { ago } from "../words";
import { logLine } from "./log-line";

/** The short log of what the guild did lately, newest first. */
export function ActivityLog({
	activity,
	className,
	href,
	now,
	wide = false,
}: {
	activity: ActivityEntry[];
	className?: string;
	/** The page with the whole log. */
	href?: string | null;
	now: string;
	/** Across the page: the entries run in columns. */
	wide?: boolean;
}) {
	return (
		<Panel
			aside={
				href && activity.length > 0 ? (
					<Link
						className="font-medium text-foreground underline-offset-4 hover:underline"
						href={href as Route}
					>
						Full log
					</Link>
				) : null
			}
			className={className}
			id="activity"
			title="Activity"
		>
			{activity.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					Nothing has happened yet.
				</p>
			) : (
				<ol
					className={
						wide ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"
					}
				>
					{activity.map((entry) => {
						const { icon, text } = logLine(entry);
						return (
							<li className="flex items-start gap-2.5 text-sm" key={entry.id}>
								{icon}
								<p className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
									{text}
									<time
										className="block text-muted-foreground text-xs"
										dateTime={entry.at}
									>
										{ago(entry.at, now)}
									</time>
								</p>
							</li>
						);
					})}
				</ol>
			)}
		</Panel>
	);
}
