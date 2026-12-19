// A season whose end staff moved (#872): the stored end is authoritative for
// the XP hook, the rollover job and the seasons after it.
import { describe, expect, test } from "bun:test";
import { mongoose, SeasonModel } from "@hype/db";

import { nextSeasonWindow, seasonAfter } from "./clock";
import { setSeasonEnd } from "./end";
import { FREEZE_GRACE_MS, runSeasonRollover } from "./freeze";
import { ensureSeasons, seasonAtTime } from "./seasons";
import { give, makePlayer, setupSeasonsDatabase } from "./seasons.fixtures";

setupSeasonsDatabase();

const actor = { id: new mongoose.Types.ObjectId(), name: "Staff" };
/** Inside Season 1 (December 2026), when staff extend it. */
const DEC_19 = new Date("2026-12-19T08:00:00Z");
/** 28 Feb 2027 23:59 SGT. */
const EXTENDED = new Date("2027-02-28T15:59:00Z");

const windows = async () =>
	(await SeasonModel.find({}).sort({ number: 1 }).lean()).map((s) => [
		s.number,
		s.startsAt.toISOString(),
		s.endsAt.toISOString(),
		s.status,
	]);

describe("next season after a stored one", () => {
	test("a calendar month after an unedited season, to the next 1st after a moved end", () => {
		expect(
			nextSeasonWindow({ endsAt: new Date("2027-01-01T00:00:00Z"), number: 1 })
		).toEqual({
			endsAt: new Date("2027-02-01T00:00:00Z"),
			name: "Season 2",
			number: 2,
			startsAt: new Date("2027-01-01T00:00:00Z"),
		});
		expect(nextSeasonWindow({ endsAt: EXTENDED, number: 1 })).toMatchObject({
			endsAt: new Date("2027-04-01T00:00:00Z"),
			number: 2,
			startsAt: EXTENDED,
		});
		expect(
			seasonAfter(
				{ endsAt: EXTENDED, number: 1 },
				new Date("2027-05-10T00:00Z")
			)
		).toMatchObject({
			endsAt: new Date("2027-06-01T00:00:00Z"),
			number: 4,
			startsAt: new Date("2027-05-01T00:00:00Z"),
		});
	});
});

describe("an extended season", () => {
	test("keeps its XP, is not rolled over early, and Season 2 starts at its new end", async () => {
		await ensureSeasons(DEC_19);
		const moved = await setSeasonEnd(1, EXTENDED, actor, "Extend", DEC_19);
		expect(moved).toMatchObject({
			endsAt: EXTENDED.toISOString(),
			number: 1,
			status: "active",
		});

		const p = await makePlayer({ country: "SG" });
		expect(await give(p, 100, new Date("2027-01-01T00:00:00Z"))).toEqual({
			endsAt: EXTENDED,
			number: 1,
			xp: 100,
		});
		expect(await give(p, 50, new Date("2027-02-15T00:00:00Z"))).toEqual({
			endsAt: EXTENDED,
			number: 1,
			xp: 150,
		});
		expect(
			await runSeasonRollover(new Date("2027-02-20T00:00:00Z"))
		).toMatchObject({ current: 1, frozen: [] });
		expect(await windows()).toEqual([
			[1, "2026-12-01T00:00:00.000Z", "2027-02-28T15:59:00.000Z", "active"],
		]);

		const after = new Date(EXTENDED.getTime() + FREEZE_GRACE_MS);
		const done = await runSeasonRollover(after);
		expect(done.current).toBe(2);
		expect(done.frozen.map((f) => f.season)).toEqual([1]);
		expect(await windows()).toEqual([
			[1, "2026-12-01T00:00:00.000Z", "2027-02-28T15:59:00.000Z", "frozen"],
			[2, "2027-02-28T15:59:00.000Z", "2027-04-01T00:00:00.000Z", "active"],
		]);
		expect((await give(p, 10, new Date("2027-03-02T00:00:00Z")))?.number).toBe(
			2
		);
		expect(await seasonAtTime(new Date("2027-01-20T00:00:00Z"))).toMatchObject({
			endsAt: EXTENDED,
			number: 1,
		});
		expect(await seasonAtTime(new Date("2027-04-15T00:00:00Z"))).toMatchObject({
			endsAt: new Date("2027-05-01T00:00:00Z"),
			number: 3,
			startsAt: new Date("2027-04-01T00:00:00Z"),
		});
	});

	test("only the running season moves, and only to a later instant", async () => {
		await ensureSeasons(DEC_19);
		await expect(
			setSeasonEnd(1, new Date("2026-12-18T00:00:00Z"), actor, "x", DEC_19)
		).rejects.toThrow("future");
		await expect(
			setSeasonEnd(1, new Date("2028-01-01T00:00:00Z"), actor, "x", DEC_19)
		).rejects.toThrow("one year");
		await expect(setSeasonEnd(9, EXTENDED, actor, "x", DEC_19)).rejects.toThrow(
			"not found"
		);
		// Season 1 ended and Season 2 opened: Season 1 can no longer move.
		const jan = new Date("2027-01-05T00:00:00Z");
		await ensureSeasons(jan);
		await expect(setSeasonEnd(1, EXTENDED, actor, "x", jan)).rejects.toThrow(
			"ended"
		);
		// The running Season 2 can (and the next season follows its new end).
		await setSeasonEnd(2, EXTENDED, actor, "x", jan);
		expect(await seasonAtTime(new Date("2027-02-20T00:00:00Z"))).toMatchObject({
			number: 2,
		});
	});
});
