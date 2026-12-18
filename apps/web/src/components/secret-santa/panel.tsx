import type { ReactNode } from "react";

/** A card of the page: a big title, an optional aside, then the body. */
export function Panel({
	title,
	children,
	aside,
}: {
	title: string;
	children: ReactNode;
	aside?: ReactNode;
}) {
	return (
		<section className="rounded-2xl bg-card p-4 sm:p-6">
			<div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
				<h2 className="font-display font-extrabold text-2xl uppercase leading-none">
					{title}
				</h2>
				{aside}
			</div>
			{children}
		</section>
	);
}

/** A panel with a few lines of muted text. */
export function Note({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<Panel title={title}>
			<div className="max-w-prose space-y-2 text-muted-foreground">
				{children}
			</div>
		</Panel>
	);
}
