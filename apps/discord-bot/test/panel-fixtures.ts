// Sample panels: the game commands run on the fixture backend, so the sample
// cards show exactly what the commands build.
import type { Backend } from "../src/backend";
import type { CardSpec } from "../src/cards/frame";
import { type Command, commandContext } from "../src/context";
import { seasonCommand } from "../src/game/season";
import { serversCommand } from "../src/game/servers";
import { type Interaction, interactionSchema } from "../src/interaction";
import { fakeGameBackend, NOW, season, servers, YOU } from "./game-fixtures";

type Over = Partial<Backend>;
type Make = (ctx: ReturnType<typeof commandContext>) => Command;

async function panel(make: Make, over: Over = {}): Promise<CardSpec> {
	const ctx = commandContext({
		backend: { ...fakeGameBackend([]), ...over } as Backend,
		color: 0,
		now: () => NOW,
		siteName: "Titan",
		siteUrl: "https://hype.titan.tf",
	});
	const interaction: Interaction = interactionSchema.parse({
		data: { name: "sample" },
		id: "200000000000000001",
		type: 2,
		user: { id: "100000000000000001" },
	});
	const { card } = await make(ctx)(interaction);
	if (!card) {
		throw new Error("the command made no card");
	}
	return card;
}

const [server] = servers().servers;

export const PANEL_SPECS: Record<string, CardSpec> = {
	season: await panel(seasonCommand),
	"season-not-linked": await panel(seasonCommand, {
		season: () => Promise.resolve(season({ you: null })),
	}),
	"season-pass": await panel(seasonCommand, {
		season: () =>
			Promise.resolve(
				season({
					you: {
						...YOU,
						pass: {
							level: 4,
							maxLevel: 20,
							name: "Winter Pass",
							nextReward: { image: null, level: 5, name: "Gift Box" },
						},
						private: true,
					},
				})
			),
	}),
	servers: await panel(serversCommand, {
		servers: () =>
			Promise.resolve(
				servers({
					servers: ["HK", "DE", "US", null].map((countryCode, i) => ({
						...(server as NonNullable<typeof server>),
						countryCode,
						name: `${server?.name} ${i + 1}`,
						players: 24 - i * 5,
					})),
				})
			),
	}),
};
