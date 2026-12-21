/** X (Twitter) card, the same picture as opengraph-image.tsx, of a patch note: its banner cropped to 1200x630. No banner or a draft: the default card. */
import { coverImage, coverMetadata, loadPatchCover } from "@/lib/og/cover";

// Drawn per request so its own Cache-Control reaches the browser and
// Cloudflare; the API read behind it is reused for an hour.
export const dynamic = "force-dynamic";

export function generateImageMetadata({
	params,
}: {
	params?: { number?: string };
}) {
	return coverMetadata(loadPatchCover(params?.number));
}

export default async function Image({
	params,
}: {
	params: Promise<{ number: string }>;
}) {
	const { number } = await params;
	return coverImage(loadPatchCover(number));
}
