// info.vdf, which tells TF2 the folder is a HUD.

import { block, leaf } from "../vdf/model";
import { writeVdf } from "../vdf/write";

/** The HUD format version TF2 expects; HUDs below it are ignored. */
export const UI_VERSION = "3";

export function infoFile(folder: string): string {
	return writeVdf({
		directives: [],
		pairs: [block(folder, [leaf("ui_version", UI_VERSION)])],
	});
}
