// A database id (Mongo ObjectId) starts with the second it was made, so a
// list that has only ids can still sort by "newest" (the item pickers).

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** When a database id was made, as ISO text; null for any other string. */
export function idTime(id: string): string | null {
	if (!OBJECT_ID.test(id)) {
		return null;
	}
	return new Date(Number.parseInt(id.slice(0, 8), 16) * 1000).toISOString();
}
