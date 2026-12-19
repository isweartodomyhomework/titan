import type { Metadata } from "next";

import { FormattingPlayground } from "@/components/core/formatting-playground";
import { LegalPage } from "@/components/core/legal-page";

export const metadata: Metadata = { title: "Formatting Help" };

export default function FormattingPage() {
	return (
		<LegalPage
			docPath="formatting"
			intro="Markdown works everywhere on the site: posts, comments, forum threads, bios and articles. HTML is escaped. Try it below."
			sections={[
				{
					anchor: "text",
					summary:
						"**bold**, *italics*, `code`, > quotes, [spoiler], [color: red].",
					title: "Text",
				},
				{
					anchor: "embedded-content",
					summary: "Links, images, [video] embeds and !item cards.",
					title: "Embedded content",
				},
				{
					anchor: "alignment",
					summary: "[center]…[/center] for text and images.",
					title: "Alignment",
				},
				{
					anchor: "mentions",
					summary:
						"Type @ and pick a player. The link follows their name changes.",
					title: "Mentions",
				},
			]}
			title="Formatting help"
		>
			<FormattingPlayground />
		</LegalPage>
	);
}
