// A player as the backend describes one, for the cards and the game commands.
import type { PlayerCard } from "../src/backend-player";

export const AVATAR_URL =
	"https://avatars.steamstatic.com/0000000000000000000000000000000000000001_full.jpg";

export const fixturePlayer = (over: Partial<PlayerCard> = {}): PlayerCard => ({
	avatar: AVATAR_URL,
	country: { code: "DE", name: "Germany" },
	deaths: 4210,
	kdr: 2.31,
	kills: 9725,
	level: 87,
	name: "Fixture Player",
	private: false,
	rank: {
		country: 3,
		overall: 12,
		region: { name: "Europe", rank: 9 },
		total: 48_213,
	},
	score: 1_284_530,
	steamId: "76561198000000001",
	...over,
});
