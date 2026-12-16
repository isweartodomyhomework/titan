import { Button } from "@hype/ui/components/button";
import { ExternalLinkIcon } from "lucide-react";

import { useCommand, useGame } from "../lib/queries";
import { HomeCard } from "./home-card";

/** Windows apps on a Mac: the paid one most players use, and a free one. */
const WINE_APPS = [
	{
		about: "Paid, with a free trial. The easiest to set up.",
		name: "CrossOver",
		url: "https://www.codeweavers.com/crossover",
	},
	{
		about: "Free and open source, with more steps. Get it only from GitHub.",
		name: "Sikarugir",
		url: "https://github.com/Sikarugir-App/Sikarugir",
	},
] as const;

/**
 * A Mac with no TF2 found: how to get one. Valve stopped the Mac version in
 * 2024, so TF2 runs in the Windows Steam of a Wine app, which the launcher
 * then finds by itself.
 */
export function MacSetup() {
	const game = useGame().data;
	const open = useCommand("open_link");
	if (!game || game.install || game.platform !== "macos") {
		return null;
	}
	return (
		<HomeCard title="TF2 on a Mac">
			<p className="max-w-prose text-muted-foreground text-sm">
				Valve stopped the Mac version of TF2 in 2024. You can still play it with
				an app that runs Windows programs: install one of these, then install
				Steam and TF2 inside it. Titan Desktop finds TF2 there, and Launch and
				Connect start it for you.
			</p>
			<ul className="grid @2xl:grid-cols-2 gap-3">
				{WINE_APPS.map(({ about, name, url }) => (
					<li
						className="flex items-center gap-4 rounded-2xl bg-muted/50 p-4"
						key={name}
					>
						<div className="min-w-0 flex-1">
							<h3 className="font-semibold text-sm">{name}</h3>
							<p className="mt-0.5 text-muted-foreground text-xs">{about}</p>
						</div>
						<Button
							aria-label={`Get ${name}`}
							onClick={() => open.mutate({ url })}
							variant="outline"
						>
							<ExternalLinkIcon data-icon="inline-start" />
							Get
						</Button>
					</li>
				))}
			</ul>
			<p className="text-muted-foreground text-sm">
				TF2 already installed? Press Look again, or choose its folder.
			</p>
		</HomeCard>
	);
}
