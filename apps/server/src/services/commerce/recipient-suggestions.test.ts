// Gift recipient suggestions (#839): friends first, then the players most
// recently on the site; never the sender, never a banned player.
import { describe, expect, test } from "bun:test";

import { BanModel, FollowModel } from "@hype/db";

import { suggestRecipients } from "./recipient-suggestions";
import { makeUser, profileOf, setupTestDb } from "./test-helpers";

setupTestDb("recipient-suggestions");

const ago = (now: Date, minutes: number) =>
	new Date(now.getTime() - minutes * 60_000);

describe("recipient suggestions", () => {
	test("friends first, then recent players, without self or banned", async () => {
		const now = new Date();
		const me = await makeUser({}, { lastSeenWebAt: now });
		const friend = await makeUser({}, { lastSeenWebAt: ago(now, 600) });
		const fan = await makeUser({}, { lastSeenWebAt: ago(now, 5) });
		const recent = await makeUser({}, { lastSeenWebAt: ago(now, 1) });
		const banned = await makeUser({}, { lastSeenWebAt: ago(now, 2) });
		await makeUser(); // never on the site
		await FollowModel.create([
			{ followeeId: friend, followerId: me },
			{ followeeId: me, followerId: friend },
			{ followeeId: me, followerId: fan },
		]);
		await BanModel.create({
			lengthSeconds: 0,
			permanent: true,
			reason: "Cheating",
			steamId: (await profileOf(banned))?.steamId ?? "",
		});

		const items = await suggestRecipients(String(me), 8, now);
		expect(items.map((i) => i.id)).toEqual([
			String(friend),
			String(recent),
			String(fan),
		]);
		expect(items.map((i) => i.online)).toEqual([false, true, true]);
	});
});
