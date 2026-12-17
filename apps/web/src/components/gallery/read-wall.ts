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

/**
 * `wall` with the pictures of `fresh`, a newer read, that it does not have
 * yet. Reads of a wall are shared for minutes, so the link to a picture staff
 * just accepted would open a wall without it.
 */
export function withNewPictures(
	wall: GallerySet,
	fresh: Omit<GallerySet, "id">
): GallerySet {
	const known = new Set(wall.images.map((image) => image.id));
	const added = fresh.images.filter((image) => !known.has(image.id));
	if (added.length === 0) {
		return wall;
	}
	const { from, to, total, years } = fresh;
	return {
		...wall,
		from,
		images: [...added, ...wall.images],
		to,
		total,
		years,
	};
}
