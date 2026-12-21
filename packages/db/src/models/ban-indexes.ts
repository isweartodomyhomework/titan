// Ban indexes, kept out of core.ts (that file is on the file-length list and
// may only shrink).
import type { Schema } from "mongoose";

/** Declares the indexes of the Ban schema. */
export function indexBanSchema(schema: Schema): void {
	schema.index({ steamId: 1, createdAt: -1 });
	schema.index({ userId: 1, createdAt: -1 });
	// The community Discord ban sync (#1361, apps/server services/discord-bans)
	// reads the rows tied to a Discord account.
	schema.index(
		{ discordUserId: 1, createdAt: -1 },
		{ partialFilterExpression: { discordUserId: { $exists: true } } }
	);
	// One document per imported SourceBans++ ban. These carry no `legacyId`:
	// in this collection every `legacyId` is a row of the legacy `ban` table.
	schema.index(
		{ sbppId: 1 },
		{ partialFilterExpression: { sbppId: { $exists: true } }, unique: true }
	);
}
