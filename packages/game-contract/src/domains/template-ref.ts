// The server template an answer of the Game API names (titantf/titan#690).
// Its own file so `maps` and `server-plugins` can use it without importing
// each other through `server-templates`.
import { z } from "zod";

/**
 * The template staff gave the calling server: its id, name and revision
 * (goes up by one with every save). Null in an answer: no template.
 */
export const TemplateRef = z.object({
	id: z.string(),
	name: z.string(),
	revision: z.number().int(),
});
export type TemplateRef = z.infer<typeof TemplateRef>;

/** The template a server applied at a map start (no name: the id is enough). */
export const TemplateApplied = z.object({
	id: z.string().max(64),
	revision: z.number().int().min(0),
});
export type TemplateApplied = z.infer<typeof TemplateApplied>;
