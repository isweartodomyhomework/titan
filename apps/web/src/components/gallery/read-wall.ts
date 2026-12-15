import { GALLERY_PAGE_MAX, type GalleryPage } from "@hype/contracts/gallery";

import type { GalleryImage, GallerySet, GallerySetId } from "./types";

type ReadPage = (
	path: string,
	query: { cursor: string | null; limit: number }
) => Promise<GalleryPage>;

/**
 * A whole wall, read page by page with `read` (the server's cached reads or
 * the browser's): each page needs the cursor of the one before.
 */
export async function readWall(
	id: GallerySetId,
	read: ReadPage,
	cursor: string | null = null,
	before: GalleryImage[] = []
): Promise<GallerySet> {
	const page = await read(`/api/gallery/${id}`, {
		cursor,
		limit: GALLERY_PAGE_MAX,
	});
	const images = [...before, ...page.images];
	if (page.nextCursor) {
		return readWall(id, read, page.nextCursor, images);
	}
	const { from, to, total, years } = page;
	return { from, id, images, to, total, years };
}
