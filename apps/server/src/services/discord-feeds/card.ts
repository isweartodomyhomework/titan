// The one look of every post the site makes in Discord: Titan blue edge, a
// linked title, and the mark with the site's name underneath.
import { absoluteSiteUrl } from "../../lib/site";

/** Titan blue (the bot cards' brand colour). */
export const BRAND_COLOR = 0x4b_de_ff;

const TITLE_MAX = 256;
const DESCRIPTION_MAX = 4000;

export interface Card {
	/** Small line above the title: what kind of post this is. */
	author?: string;
	color?: number;
	/** Discord Markdown; user text must be escaped (text.ts). */
	description?: string;
	/** After the site's name in the last line, e.g. a source. */
	footer?: string;
	/** An https picture. */
	image?: string | null;
	timestamp?: Date;
	title: string;
	/** A site path or a full https address the title links to. */
	url?: string;
}

/** A Discord message holding one card. Nobody is ever pinged by it. */
export function cardMessage(card: Card): Record<string, unknown> {
	const url = card.url?.startsWith("/") ? absoluteSiteUrl(card.url) : card.url;
	return {
		allowed_mentions: { parse: [] },
		embeds: [
			{
				color: card.color ?? BRAND_COLOR,
				footer: {
					icon_url: absoluteSiteUrl("/apple-icon.png"),
					text: card.footer ? `titan.tf · ${card.footer}` : "titan.tf",
				},
				title: card.title.slice(0, TITLE_MAX),
				...(url ? { url } : {}),
				...(card.author ? { author: { name: card.author } } : {}),
				...(card.description
					? { description: card.description.slice(0, DESCRIPTION_MAX) }
					: {}),
				...(card.image?.startsWith("https://")
					? { image: { url: card.image } }
					: {}),
				...(card.timestamp ? { timestamp: card.timestamp.toISOString() } : {}),
			},
		],
	};
}
