// Where a content pack goes (pure, unit tested). TF2 packs go into
// tf/custom; Pictures packs (target "pictures", such as We Are Titan) go to a
// folder in the player's Pictures and install without TF2.
import type { PackView } from "./types";

type Target = Partial<Pick<PackView, "target">>;

/** Whether the pack goes to the Pictures folder rather than into TF2. */
export const isPicturesPack = (pack: Target) => pack.target === "pictures";

/** The server offers the pack and it has somewhere to go. */
export const canFetchPack = (
	pack: Target & Pick<PackView, "remote">,
	tf2Found: boolean
) => pack.remote !== null && (tf2Found || isPicturesPack(pack));

/** The card's line about where a Pictures pack is saved. */
export const savedToNote = (folder: string) =>
	`Saved to ${folder}. Nothing goes into TF2.`;
