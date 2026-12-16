// HUDs and extras on the Downloads page (lib/extras.ts): not Titan packs, so
// each opens its own page or download in the browser.
import { Button } from "@hype/ui/components/button";
import { cn } from "cn";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";

import { EXTRAS, type Extra } from "../lib/extras";
import { formatNumber } from "../lib/format";
import { useCommand } from "../lib/queries";
import type { ViewMode } from "../lib/view-mode";
import { ArtCover, DetailDialog } from "./art-gallery";

function ExtraLinks({ extra }: { extra: Extra }) {
	const open = useCommand("open_link");
	return (
		<div className="flex flex-wrap justify-end gap-2">
			{extra.links.map(([label, url]) => (
				<Button
					aria-label={`${extra.name}: ${label}`}
					className="rounded-full"
					key={url}
					onClick={() => open.mutate({ url })}
					size="sm"
					variant="secondary"
				>
					<ExternalLinkIcon data-icon="inline-start" />
					{label}
				</Button>
			))}
		</div>
	);
}

function ExtraCard({ extra, view }: { extra: Extra; view: ViewMode }) {
	const [details, setDetails] = useState(false);
	const words = (
		<div className={cn("min-w-0 flex-1", view === "grid" && "px-1")}>
			<h3 className="font-display font-extrabold text-lg uppercase leading-tight tracking-tight">
				{extra.name}
			</h3>
			<p
				className={cn(
					"mt-1 text-muted-foreground text-sm",
					view === "grid" && "line-clamp-2"
				)}
			>
				{extra.description}
			</p>
			{extra.released ? (
				<p className="mt-2.5 font-mono text-muted-foreground text-xs">
					released {extra.released}
				</p>
			) : null}
		</div>
	);
	return (
		<>
			<div
				className={cn(
					"rounded-2xl bg-card",
					view === "grid" ? "flex flex-col gap-3 p-3" : "flex gap-4 p-4"
				)}
			>
				<ArtCover
					art={extra.art}
					fallback={null}
					name={extra.name}
					onOpen={() => setDetails(true)}
					view={view}
				/>
				{words}
				<div className={view === "grid" ? "" : "shrink-0 self-start"}>
					<ExtraLinks extra={extra} />
				</div>
			</div>
			<DetailDialog
				art={extra.art}
				description={extra.description}
				onOpenChange={setDetails}
				open={details}
				title={extra.name}
			>
				{extra.released ? (
					<p className="font-mono text-muted-foreground text-xs">
						released {extra.released}
					</p>
				) : null}
				<ExtraLinks extra={extra} />
			</DetailDialog>
		</>
	);
}

export function ExtrasSection({
	gridClass,
	view,
}: {
	gridClass: string;
	view: ViewMode;
}) {
	const title = "HUDs and extras";
	return (
		<section aria-label={title} className="space-y-3">
			<div className="px-1 pt-2">
				<h2 className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.14em]">
					{title}
					<span className="ml-2 font-mono tabular-nums">
						{formatNumber(EXTRAS.length)}
					</span>
				</h2>
				<p className="mt-1 text-muted-foreground text-sm">
					HUDs, mods and Titan art from the titan.tf downloads page. They open
					in your browser.
				</p>
			</div>
			<div className={gridClass}>
				{EXTRAS.map((extra) => (
					<ExtraCard extra={extra} key={extra.id} view={view} />
				))}
			</div>
		</section>
	);
}
