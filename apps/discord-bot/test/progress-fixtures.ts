// What the backend answers /contracts and /challenge with, for tests and
// sample cards.
import type {
	ChallengeView,
	ContractsView,
	ProgressBackend,
} from "../src/backend-progress";

type Board = Extract<ContractsView, { status: "ok" }>;

const CONTRACTS: Board["contracts"] = [
	{
		deadline: "2026-12-18T12:00:00.000Z",
		goal: 25,
		kind: "quest",
		name: "Kill a player: 25",
		progress: 9,
		status: "active",
	},
	{
		deadline: "2026-12-15T15:30:00.000Z",
		goal: 15,
		kind: "job",
		name: "Fixture Payload Shift",
		progress: 11,
		status: "active",
	},
	{
		deadline: null,
		goal: 600,
		kind: "side",
		name: "Fixture [x](https://e.x) @everyone",
		progress: 600,
		status: "complete",
	},
	{
		deadline: null,
		goal: 3,
		kind: "challenge",
		name: "Фикстура pack",
		progress: 0,
		status: "active",
	},
];

export const contracts = (over: Partial<Board> = {}): ContractsView => ({
	contracts: CONTRACTS,
	held: 4,
	nextRestockAt: "2026-12-15T18:00:00.000Z",
	private: false,
	quests: { active: 1, max: 5 },
	side: { perDay: 3, today: 1 },
	status: "ok",
	...over,
});

export const challenge = (
	over: Partial<ChallengeView> = {}
): ChallengeView => ({
	top: [
		["Fixture Alpha", 3120],
		["Фикстура Браво", 2410.5],
		["Fixture with a very long name that runs on and on", 990],
	].map(([name, points], i) => ({
		name: name as string,
		points: points as number,
		rank: i + 1,
	})),
	week: {
		completedAt: null,
		endsAt: "2026-12-21T00:00:00.000Z",
		goal: 50_000,
		name: "Damage Tanks",
		number: 7,
		participants: 184,
		progress: 31_250,
		status: "active",
	},
	you: { points: 420, private: false, rank: 18 },
	...over,
});

export const fakeProgressBackend = (calls: string[]): ProgressBackend => ({
	challenge(discordId) {
		calls.push(`challenge:${discordId}`);
		return Promise.resolve(challenge());
	},
	contracts(discordId) {
		calls.push(`contracts:${discordId}`);
		return Promise.resolve(contracts());
	},
});
