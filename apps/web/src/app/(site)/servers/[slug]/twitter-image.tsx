/** X (Twitter) card, the same picture as opengraph-image.tsx, of a game server: cover, name, map, region and players. The region lists (/servers/eu) and missing servers share the site's default card. */
import { loadServer } from "@/lib/og/load";
import { cardImage, cardMetadata, drawServer } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { slug?: string };
}) {
	return cardMetadata(loadServer(params?.slug));
}

export default async function Image({
	params,
}: {
	params: Promise<{ slug: string }>;
}) {
	const { slug } = await params;
	return cardImage(loadServer(slug), drawServer, CARD_CACHE.server);
}
