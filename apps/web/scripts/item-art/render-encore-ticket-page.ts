// Runs in the browser for render-encore-ticket.ts: loads the site's display
// font, draws the Encore Ticket and hands it back as WebP (the item picture
// and its 256px shop tile copy) and PNG (for review).
import { renderTicket } from "./encore-ticket-scene.js";
import { itemStills } from "./item-art-stills";

const font = new FontFace("EncoreDisplay", "url(/display.ttf)");
document.fonts.add(await font.load());
(
	window as unknown as { ticketPictures: Record<string, string> }
).ticketPictures = itemStills(
	"encore-ticket",
	renderTicket(512, "EncoreDisplay")
);
