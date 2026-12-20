/** X (Twitter) card, the same picture as opengraph-image.tsx, of a forum thread: title, category, author and replies. Missing or not public: the default card, public/og/titan.png. */
import { loadThread } from "@/lib/og/load";
import { cardImage, cardMetadata, drawThread } from "@/lib/og/render";
import { CARD_CACHE } from "@/lib/og/theme";

// Drawn per request so its own Cache-Control (CARD_CACHE) reaches the
// browser and Cloudflare; the API reads behind it are reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { id?: string };
}) {
	return cardMetadata(loadThread(params?.id));
}

export default async function Image({
	params,
}: {
	params: Promise<{ id: string }>;
}) {
	const { id } = await params;
	return cardImage(loadThread(id), drawThread, CARD_CACHE.thread);
}
