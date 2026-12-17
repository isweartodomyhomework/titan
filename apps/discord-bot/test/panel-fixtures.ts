// Sample panels: the game commands run on the fixture backend, so the sample
// cards show exactly what the commands build.
import type { Backend } from "../src/backend";
import type { CardSpec } from "../src/cards/frame";
import { type Command, commandContext } from "../src/context";
import { challengeCommand } from "../src/game/challenge";
import { contractsCommand } from "../src/game/contracts";
import { eventsCommand } from "../src/game/events";
import { guildCommand } from "../src/game/guild";
import { inventoryCommand, walletCommand } from "../src/game/inventory";
import { itemCommand } from "../src/game/item";
import { profileCommand } from "../src/game/profile";
import { seasonCommand } from "../src/game/season";
import { serversCommand } from "../src/game/servers";
import { type Interaction, interactionSchema } from "../src/interaction";
import {
	fakeGameBackend,
	NOW,
	profile,
	season,
	servers,
	YOU,
} from "./game-fixtures";
import { challenge, contracts } from "./progress-fixtures";
import { inventory } from "./world-fixtures";

type Over = Partial<Backend>;
type Make = (ctx: ReturnType<typeof commandContext>) => Command;

async function panel(
	make: Make,
	over: Over = {},
	options?: Record<string, string>
): Promise<CardSpec> {
	const ctx = commandContext({
		backend: { ...fakeGameBackend([]), ...over } as Backend,
		color: 0,
		now: () => NOW,
		siteName: "Titan",
		siteUrl: "https://titan.tf",
	});
	const interaction: Interaction = interactionSchema.parse({
		data: {
			name: "sample",
			options: Object.entries(options ?? {}).map(([name, value]) => ({
				name,
				type: 3,
				value,
			})),
		},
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
	profile: await panel(profileCommand),
	"profile-new-player": await panel(profileCommand, {
		profile: () =>
			Promise.resolve(
				profile(
					{
						badges: [],
						badgesOwned: 0,
						guild: null,
						hoursPlayed: null,
						title: null,
						xpForNextLevel: 2000,
						xpIntoLevel: 0,
					},
					"Друг Фёдора"
				)
			),
	}),
	challenge: await panel(challengeCommand),
	"challenge-not-linked": await panel(challengeCommand, {
		challenge: () => Promise.resolve(challenge({ you: null })),
	}),
	contracts: await panel(contractsCommand),
	"contracts-empty": await panel(contractsCommand, {
		contracts: () =>
			Promise.resolve(
				contracts({ contracts: [], held: 0, quests: { active: 0, max: 5 } })
			),
	}),
	events: await panel(eventsCommand),
	guild: await panel(guildCommand, {}, { tag: "FIX" }),
	inventory: await panel(inventoryCommand),
	"inventory-empty": await panel(inventoryCommand, {
		inventory: () =>
			Promise.resolve(inventory({ held: 0, top: [], total: 0, valueCents: 0 })),
	}),
	item: await panel((ctx) => itemCommand(ctx, "item"), {}, { name: "hat" }),
	market: await panel((ctx) => itemCommand(ctx, "market"), {}, { name: "hat" }),
	wallet: await panel(walletCommand),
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
					online: 24 + 19 + 14 + 9,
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
