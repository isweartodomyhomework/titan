// Domain contract: server-admin, server templates (titantf/titan#690). Staff
// give a server a template in the admin panel (Servers > Templates): a map
// pool, a plugin pack, settings and mode packs. The server learns which one
// from the `template` of `GET /maps/pool` and `GET /plugins/wanted`, says in
// `POST /plugins/report` which one it applied, and reads what is per map
// after the map configs ran:
//
//   GET /configs/current?map=<map>   settings and plugins for this map (ETag/304)
//
// Changes apply at the next map change, never during a round.
import { z } from "zod";

import { MapName } from "./maps";
import { TemplateRef } from "./template-ref";

/** `GET /configs/current` query: the map the server is on. */
export const ConfigsCurrentQuery = z.object({ map: MapName });
export type ConfigsCurrentQuery = z.infer<typeof ConfigsCurrentQuery>;

/**
 * `GET /configs/current?map=<map>` (server token, ETag/304): what the admin
 * panel's configs say for the calling server on this map.
 * - `settings`: every level (all servers, template, mode packs, the server,
 *   the map) resolved for this map, a later level winning; console variables
 *   with their values.
 * - `plugins`: only what a mode pack or a map line says for this map (file
 *   below `plugins/` without `.smx`, on or off); what holds for the whole
 *   server is in `GET /plugins/wanted`.
 * No template and nothing set: `{ template: null, settings: [], plugins: [] }`.
 */
export const ConfigsCurrentResponse = z.object({
	plugins: z.array(z.object({ name: z.string(), on: z.boolean() })),
	settings: z.array(z.object({ name: z.string(), value: z.string() })),
	template: TemplateRef.nullable(),
});
export type ConfigsCurrentResponse = z.infer<typeof ConfigsCurrentResponse>;
