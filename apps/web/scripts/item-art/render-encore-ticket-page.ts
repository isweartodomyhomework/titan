// Runs in the browser for render-encore-ticket.ts: loads the site's display
// font, draws the Encore Ticket and hands it back as WebP (the item picture)
// and PNG (for review).
import { renderTicket } from "./encore-ticket-scene.js";

const font = new FontFace("EncoreDisplay", "url(/display.ttf)");
document.fonts.add(await font.load());
const still = renderTicket(512, "EncoreDisplay");
(
	window as unknown as { ticketPictures: Record<string, string> }
).ticketPictures = {
	"encore-ticket.png": still.toDataURL("image/png"),
	"encore-ticket.webp": still.toDataURL("image/webp", 0.9),
};
