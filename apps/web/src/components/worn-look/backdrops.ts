// Avatar backdrops: the ground behind a player's worn look, wherever that
// look stands in for their avatar (lists, chat, the profile, the "Worn in
// game" card). They are Flair items (kind "backdrop"): one list, the
// catalogue's, for every picker.
//
// The art is CSS only, one rule per id (flair.css, flair-warpaints.css and
// backdrops.css). The worn look itself is one see-through picture, so
// changing the backdrop never draws the look again.
import { type FlairItem, flairOfKind } from "@hype/contracts/flair-catalog";

const PREFIX = "backdrop-";

export const BACKDROPS: readonly FlairItem[] = flairOfKind("backdrop");

const BY_ID = new Map(BACKDROPS.map((backdrop) => [backdrop.id, backdrop]));

/** The backdrop with this id; null for none, which is the team wall. */
export const backdropById = (id: string | null | undefined): FlairItem | null =>
	BY_ID.get(id ?? "") ?? null;

/** "backdrop-night" to "night": the name its art class ends in. */
export const backdropSlug = (id: string): string =>
	id.startsWith(PREFIX) ? id.slice(PREFIX.length) : id;
