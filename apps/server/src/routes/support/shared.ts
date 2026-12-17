import { z } from "zod";

import { type AppContext, currentUser } from "../../lib/http";
import type { Actor } from "../../services/support/tickets";

/** Resolve the acting user (session user + profile) for support services. */
export function actorOf(c: AppContext): Actor {
	const user = currentUser(c);
	const profile = c.get("profile");
	return {
		name: profile?.name || user.name,
		role: user.role ?? "user",
		steamId:
			profile?.steamId ?? (user.steamId as string | undefined | null) ?? null,
		userId: user.id,
	};
}

/** Optional actor for public routes. */
export const maybeActor = (c: AppContext): Actor | null =>
	c.get("user") ? actorOf(c) : null;

export { line, optionalText, text } from "../../lib/text-schemas";

/** Route param `:number` (ticket / invoice / server / article number). */
export const numberParam = z.object({
	number: z.coerce.number().int().positive().max(2_147_483_647),
});
