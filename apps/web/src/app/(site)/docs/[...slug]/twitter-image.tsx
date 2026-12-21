/** X (Twitter) card, the same picture as opengraph-image.tsx, of a docs page: its section, title and description. Unknown page: the default card, public/og/titan.png. */
import { drawDocs, loadDocs } from "@/lib/og/docs-card";
import { cardImage, cardMetadata } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { slug?: string[] };
}) {
	return cardMetadata(loadDocs(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string[] }>;
}) {
	const { slug } = await params;
	return cardImage(loadDocs(slug), drawDocs, CARD_CACHE.docs);
}
