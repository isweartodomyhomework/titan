/** X (Twitter) card, the same picture as opengraph-image.tsx, of a docs page: its section, title and description. Unknown page: the default card, public/og/titan.png. */
import { drawDocs, loadDocs } from "@/lib/og/docs-card";
import { cardImage } from "@/lib/og/render";
import { CARD_CACHE, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare.
export const dynamic = "force-dynamic";

// Static metadata: Next.js refuses generateImageMetadata under a catch-all
// route ("Catch-all must be the last part of the URL").
export const alt = "titan.tf docs";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string[] }>;
}) {
	const { slug } = await params;
	return cardImage(loadDocs(slug), drawDocs, CARD_CACHE.docs);
}
