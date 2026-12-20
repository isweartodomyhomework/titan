/** X (Twitter) card, the same picture as opengraph-image.tsx, of one copy of an item: art on its quality colour, name, serial and owners. Missing or not public: the default card, public/og/titan.png. */
import { loadItem } from "@/lib/og/load";
import { cardImage, cardMetadata, drawItem } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { serial?: string };
}) {
	return cardMetadata(loadItem(params?.serial));
}

export default async function Image({
	params,
}: {
	params: Promise<{ serial: string }>;
}) {
	const { serial } = await params;
	return cardImage(loadItem(serial), drawItem, CARD_CACHE.item);
}
