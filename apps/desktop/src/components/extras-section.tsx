// The brand kit on the Downloads page (lib/extras.ts): a page of titan.tf,
// opened inside the launcher.
import { ArrowRightIcon } from "lucide-react";

import { BRAND_KIT } from "../lib/extras";
import { openSitePage } from "../lib/site-pages";
import type { ViewMode } from "../lib/view-mode";
import { DlButton, DownloadItem } from "./download-item";

export function BrandKitItem({ view }: { view: ViewMode }) {
	const { art, description, meta, name, path } = BRAND_KIT;
	const open = () => openSitePage(path);
	return (
		<DownloadItem
			action={
				<DlButton
					icon={<ArrowRightIcon />}
					iconOnly={view === "compact"}
					label="Open"
					name={`${name}: open`}
					onClick={open}
				/>
			}
			art={art}
			description={description}
			meta={meta}
			name={name}
			onOpen={open}
			team="brand"
			view={view}
		/>
	);
}
