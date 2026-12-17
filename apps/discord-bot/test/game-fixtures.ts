// What the backend answers the game commands with, for tests and sample cards.
import type {
	GameBackend,
	ProfileLookup,
	SeasonView,
	ServersView,
} from "../src/backend-game";
import { fixturePlayer } from "./player-fixtures";
import { fakeProgressBackend } from "./progress-fixtures";
import { fakeWorldBackend } from "./world-fixtures";

export const SERVER_ID = "65f000000000000000000001";
/** Half way through the fixture season. */
export const NOW = Date.parse("2026-12-15T12:00:00.000Z");

const SEASON = {
	active: true,
	endsAt: "2027-01-01T00:00:00.000Z",
	name: "Season 1",
	number: 1,
};

export const YOU: NonNullable<SeasonView["you"]> = {
	level: 23,
	name: "Alpha",
	nextBadge: { level: 30 },
	pass: null,
	private: false,
	rank: 12,
	xp: 48_210,
	xpForNextLevel: 4200,
	xpIntoLevel: 1380,
};

const TOP: SeasonView["top"] = [
	["us", "Fixture Alpha", 50, 354_840],
	["ru", "Фикстура Браво", 49, 331_002],
	["jp", "フィクスチャ", 44, 270_900],
	["gb", "Fixture with a very long name that runs on and on", 41, 233_410],
	[null, "Fixture [x](https://e.x) @everyone", 38, 201_777],
].map(([countryCode, name, level, xp], i) => ({
	countryCode: countryCode as string | null,
	level: level as number,
	name: name as string,
	rank: i + 1,
	xp: xp as number,
}));

export const season = (over: Partial<SeasonView> = {}): SeasonView => ({
	season: SEASON,
	top: TOP,
	you: YOU,
	...over,
});

export const servers = (over: Partial<ServersView> = {}): ServersView => ({
	online: 24,
	servers: [
		{
			bots: 4,
			countryCode: "HK",
			id: SERVER_ID,
			map: "Payload Badwater",
			name: "Fixture x1000 Hong Kong",
			players: 24,
			slots: 32,
		},
	],
	statusKnown: true,
	...over,
});

type Profile = Extract<ProfileLookup, { status: "ok" }>["profile"];

export const PROFILE: Profile = {
	badges: ["Fixture Season 1 badge", "Fixture event badge"].map((name) => ({
		image: null,
		name,
	})),
	badgesOwned: 7,
	guild: { name: "Fixture Guild", tag: "FIX" },
	hoursPlayed: 142.5,
	title: "Titan+",
	xpForNextLevel: 20_000,
	xpIntoLevel: 8210,
};

export const profile = (
	over: Partial<Profile> = {},
	name?: string
): ProfileLookup => ({
	player: fixturePlayer(name ? { name } : {}),
	profile: { ...PROFILE, ...over },
	status: "ok",
});

export const fakeGameBackend = (calls: string[]): GameBackend => ({
	...fakeProgressBackend(calls),
	...fakeWorldBackend(calls),
	profile(wanted) {
		calls.push(`profile:${JSON.stringify(wanted)}`);
		return Promise.resolve(profile());
	},
	season(discordId) {
		calls.push(`season:${discordId}`);
		return Promise.resolve(season());
	},
	servers() {
		calls.push("servers");
		return Promise.resolve(servers());
	},
});
