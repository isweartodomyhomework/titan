// The "Title" kind of the Staff Item Editor (#945), apart from
// ./staff-item-kinds so that file stays short. A title item is a "Player
// Title"; its function is the colour of the title, 6 hex digits without "#"
// like a name tag's. The game shows it lifted to read on black
// (./title-colour liftForGame).

import { TITLE_ITEM_TYPE, TITLE_NAME_PREFIX } from "./player-titles";
import type { ItemKindDef } from "./staff-item-kinds";

export const TITLE_ITEM_KIND: ItemKindDef = {
	group: "cosmetic",
	hint: `The colour of the title. The title text is the item name after "${TITLE_NAME_PREFIX}".`,
	id: "title",
	input: "color",
	label: "Title",
	types: [TITLE_ITEM_TYPE],
};
