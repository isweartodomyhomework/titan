// The "Title" kind of the Staff Item Editor (#945), apart from
// ./staff-item-kinds so that file stays short. A title item is a "Player
// Title"; its function is the colour of the title, 6 hex digits without "#"
// like a name tag's, or a gradient spec ("sweep 7 RRGGBB RRGGBB ...",
// ./title-gradient, #1343). The game shows it lifted to read on black
// (./title-colour liftForGame).

import { TITLE_ITEM_TYPE, TITLE_NAME_PREFIX } from "./player-titles";
import type { ItemKindDef } from "./staff-item-kinds";

const HEX = "[0-9A-Fa-f]{6}";

/** One colour, or a gradient: sweep or pulse, seconds, 2 to 8 colours. */
export const TITLE_FUNCTION_FORMAT = new RegExp(
	`^(?:${HEX}|(?:sweep|pulse) \\d{1,2}(?:\\.\\d)? ${HEX}(?: ${HEX}){1,7})$`
);

export const TITLE_ITEM_KIND: ItemKindDef = {
	functionFormat: TITLE_FUNCTION_FORMAT,
	group: "cosmetic",
	hint: `The colour of the title, or a gradient that moves or pulses. The title text is the item name after "${TITLE_NAME_PREFIX}".`,
	id: "title",
	input: "color",
	label: "Title",
	types: [TITLE_ITEM_TYPE],
};