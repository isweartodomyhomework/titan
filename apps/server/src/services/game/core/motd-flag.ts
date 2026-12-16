// Switch `motdSignIn` (#481): whether the in-game MOTD may sign a player in
// (services/game/core/motd.ts). OFF unless `feature_flags` holds
// `{ key: "motdSignIn", enabled: true }`; a failed read counts as OFF.
// Kept out of the admin flag registry for now: listing it there changes the
// committed API reference. Reads are cached in process for 5 s, like
// services/core/flags.ts.
import { FeatureFlagModel } from "@hype/db";

export const MOTD_SIGN_IN_FLAG = "motdSignIn";

const CACHE_MS = 5000;

let cache: { at: number; value: Promise<boolean> } | null = null;

export function isMotdSignInOn(now = Date.now()): Promise<boolean> {
	if (cache && now - cache.at < CACHE_MS) {
		return cache.value;
	}
	const value = FeatureFlagModel.findOne({ key: MOTD_SIGN_IN_FLAG })
		.select("enabled")
		.lean<{ enabled?: boolean }>()
		.then((doc) => doc?.enabled === true)
		.catch(() => false);
	cache = { at: now, value };
	return value;
}

export function clearMotdSignInCache(): void {
	cache = null;
}

/** Turn the switch on or off (tests and preview databases; prod waits for Security). */
export async function setMotdSignIn(enabled: boolean): Promise<void> {
	await FeatureFlagModel.updateOne(
		{ key: MOTD_SIGN_IN_FLAG },
		{ $set: { enabled, updatedAt: new Date() } },
		{ upsert: true }
	);
	clearMotdSignInCache();
}
