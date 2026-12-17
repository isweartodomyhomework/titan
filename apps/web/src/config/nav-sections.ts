/**
 * The sidebar under the main tabs (#742): its rows in their default order,
 * in sections of related pages, most used first. The player can still hide
 * and move each row (Customise); the section names show while their order
 * keeps every section together.
 */
export const NAV_SECTIONS: readonly {
	hrefs: readonly string[];
	title: string;
}[] = [
	{ hrefs: ["/notifications", "/chat", "/guilds"], title: "Social" },
	{
		hrefs: ["/events", "/arcade", "/contracts", "/battlepass", "/maps"],
		title: "Play",
	},
	{ hrefs: ["/inventory", "/shop", "/trading", "/plus"], title: "Items" },
	{ hrefs: ["/workshop", "/sfm", "/downloads"], title: "Create" },
];

const SECTION_OF = new Map(
	NAV_SECTIONS.flatMap((section) =>
		section.hrefs.map((href) => [href, section.title] as const)
	)
);

/**
 * The section names to show for rows in this order: the name before the
 * first row of each section. None at all when the order splits a section
 * (the player moved a row into another one) or holds a row of no section:
 * then the rows show as one list, in the player's order.
 */
export function sectionHeadings(hrefs: readonly string[]): Map<number, string> {
	const headings = new Map<number, string>();
	const seen = new Set<string>();
	let current: string | undefined;
	for (const [index, href] of hrefs.entries()) {
		const section = SECTION_OF.get(href);
		if (!section) {
			return new Map();
		}
		if (section !== current) {
			if (seen.has(section)) {
				return new Map();
			}
			seen.add(section);
			headings.set(index, section);
			current = section;
		}
	}
	return headings;
}
