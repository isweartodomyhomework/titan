// The staff player search reads pasted Steam profile links (/admin/staff "Add member").
import { describe, expect, test } from "bun:test";

import { profileQuery, resolveProfileLink } from "./user-query";

const STEAM_ID = "76561198088419275";

describe("Steam profile links in the staff player search", () => {
	test("a /profiles/ link searches its SteamID64", () => {
		const filter = profileQuery(
			`https://steamcommunity.com/profiles/${STEAM_ID}/`
		) as { $or: Record<string, unknown>[] };
		expect(filter.$or).toContainEqual({ steamId: STEAM_ID });
	});

	test("an /id/ link is resolved through Steam to its SteamID64", async () => {
		const asked: string[] = [];
		const q = await resolveProfileLink(
			"steamcommunity.com/id/gaben",
			(name) => {
				asked.push(name);
				return Promise.resolve(STEAM_ID);
			}
		);
		expect(asked).toEqual(["gaben"]);
		expect(q).toBe(STEAM_ID);
	});

	test("names, ids and failed lookups are searched as typed", async () => {
		const never = () => Promise.reject(new Error("not asked"));
		expect(await resolveProfileLink("Heavy", never)).toBe("Heavy");
		expect(await resolveProfileLink(STEAM_ID, never)).toBe(STEAM_ID);
		expect(await resolveProfileLink(undefined, never)).toBeUndefined();
		const link = "https://steamcommunity.com/id/nobody-here";
		expect(await resolveProfileLink(link, () => Promise.resolve(null))).toBe(
			link
		);
		expect(
			await resolveProfileLink(link, () => Promise.reject(new Error("down")))
		).toBe(link);
	});
});
