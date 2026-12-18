import type { ReactNode } from "react";

/**
 * A part of the Supply Store page: its title, one line on what it holds and,
 * optionally, a line under it (the daily shelves' countdown).
 */
export function SectionTitle({
	id,
	title,
	lead,
	meta,
}: {
	id: string;
	title: string;
	lead: string;
	meta?: ReactNode;
}) {
	return (
		<div className="space-y-1">
			<h2
				className="font-display font-extrabold text-2xl uppercase leading-none"
				id={id}
			>
				{title}
			</h2>
			<p className="max-w-prose text-muted-foreground text-sm">{lead}</p>
			{meta}
		</div>
	);
}
