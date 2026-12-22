// The Halloween spell packs (#364): "Road to a Wizard" counts player
// eliminations with Meteor Shower, Fireball and Swarm of Bats, "Road to a
// Robotic Wizard" the same spells against robots in MvM. Both are made once
// and off (spells are off on the servers until staff turn them on).
import { expect, test } from "bun:test";

import {
	ChallengeModel,
	ChallengeSetModel,
	ChallengeSetRewardModel,
	LawModuleModel,
	StoreItemModel,
} from "@hype/db";
import { LawFilterSchema } from "@hype/game-contract";

import {
	ensureSeasonPack,
	ROAD_TO_A_ROBOTIC_WIZARD,
	ROAD_TO_A_WIZARD,
	SEASON_PACKS,
} from "../../challenges/season-pack";
import { SPELL_KILL } from "../../challenges/spell-packs";
import { setupSuite } from "./challenges-contracts.fixtures";

setupSuite();

const SPELLS = [SPELL_KILL.meteorShower, SPELL_KILL.fireball, SPELL_KILL.bats];

/** The law module `kill` and the reward items; the id of `kill`. */
const seed = async () => {
	const [kill] = await LawModuleModel.insertMany([{ code: "kill" }]);
	await StoreItemModel.insertMany(
		[2302, 2303, 2518].map((legacyId) => ({
			legacyId,
			name: `item ${legacyId}`,
		}))
	);
	return String(kill?._id);
};

const madePack = async (seasonKey: string) => {
	const set = await ChallengeSetModel.findOne({ seasonKey }).lean();
	const challenges = await ChallengeModel.find({ setId: set?._id }).lean();
	const rewards = await ChallengeSetRewardModel.countDocuments({
		setId: set?._id,
	});
	return { challenges, rewards, set };
};

test("both spell packs are in the season list the job makes (#364)", () => {
	expect(SEASON_PACKS).toContain(ROAD_TO_A_WIZARD);
	expect(SEASON_PACKS).toContain(ROAD_TO_A_ROBOTIC_WIZARD);
	expect(SPELLS).toEqual([68, 70, 73]);
});

test("Road to a Wizard is made once, off, with one spell kill type per challenge (#364)", async () => {
	const kill = await seed();
	expect((await ensureSeasonPack(ROAD_TO_A_WIZARD)).created).toBe(true);
	expect(await ensureSeasonPack(ROAD_TO_A_WIZARD)).toMatchObject({
		reason: "exists",
	});

	const { challenges, rewards, set } = await madePack(
		"halloween-road-to-a-wizard"
	);
	expect(set).toMatchObject({ enabled: false, expiresAt: null });
	expect(challenges).toHaveLength(3);
	const kinds = challenges.map((c) => {
		expect(String(c.lawModuleId)).toBe(kill);
		const filter = LawFilterSchema.parse(c.filter);
		expect(filter.target).toMatchObject({ kind: "human", self: false });
		expect(filter.gamemodes).toBeUndefined();
		return filter.killTypes?.any?.[0];
	});
	expect(kinds.sort((a, b) => Number(a) - Number(b))).toEqual(SPELLS);
	expect(rewards).toBe(3);
});

test("Road to a Robotic Wizard is made once, off, for robots in MvM only (#364)", async () => {
	const kill = await seed();
	expect((await ensureSeasonPack(ROAD_TO_A_ROBOTIC_WIZARD)).created).toBe(true);

	const { challenges, rewards, set } = await madePack(
		"mvm-road-to-a-robotic-wizard"
	);
	expect(set).toMatchObject({ enabled: false, expiresAt: null });
	expect(challenges).toHaveLength(3);
	const kinds = challenges.map((c) => {
		expect(String(c.lawModuleId)).toBe(kill);
		const filter = LawFilterSchema.parse(c.filter);
		expect(filter.target).toMatchObject({ kind: "robot" });
		expect(filter.gamemodes).toEqual({ any: ["*mvm*"] });
		return filter.killTypes?.any?.[0];
	});
	expect(kinds.sort((a, b) => Number(a) - Number(b))).toEqual(SPELLS);
	expect(rewards).toBe(3);
});
