// `player.settings.set` (per-key last-write-wins, ARCHITECTURE.md §9.3 item 9)
// and the foundation `settings` snapshot section.
import { PLAYER_SETTING_DEFAULTS } from "@hype/contracts/player-settings";
import { ProfileModel } from "@hype/db";
import {
	GAME_SETTING_KEYS,
	type GameSettingKey,
	type GameSettings,
	GameSettingsSchema,
	playerSettingsSet,
} from "@hype/game-contract";

import { chatPrefixOf } from "../../core/player-settings";
import {
	registerEvent,
	registerRevWatch,
	registerSnapshotSection,
} from "./registry";

/** Default of every key: the shared list, and the fields only the game has. */
const DEFAULTS = GameSettingsSchema.parse({
	...PLAYER_SETTING_DEFAULTS,
	chatPrefix: "",
	installed: false,
	levelTiers: PLAYER_SETTING_DEFAULTS.chatPrefix,
} satisfies GameSettings);

/**
 * Stored settings → section body (every key, defaults filled, schema-shaped).
 * The chat prefix is the player's newest choice, from the game or the website,
 * in both of its fields; `levelTiers` cannot say "None" (-1), `chatPrefix` can.
 */
export function settingsBody(
	profile: { gameSettings?: unknown } | null
): GameSettings {
	const stored = profile?.gameSettings as Record<string, unknown> | undefined;
	const out: Record<string, unknown> = {};
	for (const key of GAME_SETTING_KEYS) {
		const v = stored?.[key];
		const parsed = GameSettingsSchema.shape[key].safeParse(v);
		out[key] = parsed.success ? parsed.data : DEFAULTS[key];
	}
	const prefix = chatPrefixOf(profile);
	out.chatPrefix = String(prefix);
	out.levelTiers = prefix < 0 ? DEFAULTS.levelTiers : prefix;
	return out as GameSettings;
}

function stampOf(map: unknown, key: string): Date | null {
	if (map instanceof Map) {
		const v = map.get(key);
		return v instanceof Date ? v : null;
	}
	if (map && typeof map === "object") {
		const v = (map as Record<string, unknown>)[key];
		return v instanceof Date ? v : null;
	}
	return null;
}

export function registerSettings(): void {
	registerEvent(playerSettingsSet, async (ctx, payload, session) => {
		if (!ctx.userId) {
			ctx.reject("NOT_PRESENT");
		}
		const profile = await ProfileModel.findOne(
			{ userId: ctx.userId },
			{ gameSettingsUpdatedAt: 1 },
			{ session }
		).lean();
		const applied: string[] = [];
		const ignored: string[] = [];
		const $set: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(payload.patch)) {
			const stamp = stampOf(profile?.gameSettingsUpdatedAt, key);
			// A newer website (or game) write wins over a replayed older one.
			if (stamp && stamp.getTime() > ctx.occurredAt.getTime()) {
				ignored.push(key);
				continue;
			}
			$set[`gameSettings.${key as GameSettingKey}`] = value;
			$set[`gameSettingsUpdatedAt.${key}`] = ctx.occurredAt;
			applied.push(key);
		}
		if (applied.length > 0) {
			await ProfileModel.updateOne(
				{ userId: ctx.userId },
				{ $set },
				{ session }
			);
			ctx.touch(ctx.steamId as string, "settings");
		}
		return { applied: applied.sort(), ignored: ignored.sort() };
	});

	registerSnapshotSection("settings", {
		load: ({ profile }) => Promise.resolve(settingsBody(profile)),
	});

	// A change on the website or in the launcher reaches a connected player too.
	registerRevWatch({
		collection: "profiles",
		fields: ["gameSettings"],
		keyOf: (doc) =>
			typeof doc.steamId === "string" ? { steamId: doc.steamId } : null,
		sections: ["settings"],
	});
}
