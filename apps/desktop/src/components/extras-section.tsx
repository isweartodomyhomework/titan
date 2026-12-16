// HUDs, mods and Titan art on the Downloads page (lib/extras.ts): not Titan
// packs, so each opens its own page or download in the browser.
import { ExternalLinkIcon } from "lucide-react";

import { type Extra, extraKey } from "../lib/extras";
import { useCommand } from "../lib/queries";
import type { ViewMode } from "../lib/view-mode";
import { DlButton, DownloadItem } from "./download-item";

export function ExtraItem({
	extra,
	onOpen,
	view,
}: {
	extra: Extra;
	onOpen: (key: string) => void;
	view: ViewMode;
}) {
	const open = useCommand("open_link");
	const [first] = extra.links;
	return (
		<DownloadItem
			action={
				first ? (
					<DlButton
						icon={<ExternalLinkIcon />}
						iconOnly={view === "compact"}
						label={extra.verb}
						name={`${extra.name}: ${extra.verb.toLowerCase()}`}
						onClick={() => open.mutate({ url: first[1] })}
					/>
				) : null
			}
			art={extra.art}
			description={extra.description}
			meta={extra.meta}
			name={extra.name}
			onOpen={() => onOpen(extraKey(extra))}
			team={extra.team}
			view={view}
		/>
	);
}
