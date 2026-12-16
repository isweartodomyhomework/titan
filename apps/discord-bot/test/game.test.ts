// The game commands: what each one shows, who sees it, and what it says when
// there is nothing to show.
import { describe, expect, test } from "bun:test";

import type { Backend } from "../src/backend";
import type { PanelSpec } from "../src/cards/panel";
import { createCommands } from "../src/commands";
import { interactionSchema } from "../src/interaction";
import { timeLeft } from "../src/text";
import { command, fakeBackend, ID } from "./fixtures";
import { NOW, SERVER_ID, season, servers, YOU } from "./game-fixtures";

const SITE = "https://hype.example.com";
const EPHEMERAL = 64;

function bot(over: Partial<Backend> = {}) {
	const fake = fakeBackend();
	const handle = createCommands({
		backend: { ...fake.backend, ...over },
		color: 0,
		now: () => NOW,
		siteName: "Hype",
		siteUrl: SITE,
	});
	const run = async (
		name: string,
		id = ID.alpha,
		options?: { name: string; type: number; value: unknown }[]
	) => {
		const res = await handle(
			interactionSchema.parse(command(name, id, options))
		);
		const embed = res.data?.embeds?.[0] as
			| { description: string; title: string; url: string }
			| undefined;
		const buttons = (
			(res.data?.components?.[0] ?? { components: [] }) as {
				components: { label: string; url: string }[];
			}
		).components;
		return {
			buttons,
			card: res.card as PanelSpec | undefined,
			content: res.data?.content,
			embed,
			private: res.data?.flags === EPHEMERAL,
		};
	};
	return { calls: fake.calls, run };
}

describe("time left", () => {
	test("days, then hours, then the end", () => {
		const at = (ms: number) => timeLeft(new Date(NOW + ms).toISOString(), NOW);
		expect(at(16.5 * 86_400_000)).toBe("16 days left");
		expect(at(86_400_000)).toBe("1 day left");
		expect(at(5 * 3_600_000)).toBe("5 hours left");
		expect(at(60_000)).toBe("Less than an hour left");
		expect(at(0)).toBe("Ended");
		expect(timeLeft("not a date", NOW)).toBe("Ended");
	});
});

describe("/season", () => {
	test("shows the asker's standing, the time left and the top players", async () => {
		const { calls, run } = bot();
		const res = await run("season");
		expect(calls).toEqual([`season:${ID.alpha}`]);
		expect(res.private).toBe(false);
		expect(res.card).toMatchObject({
			kind: "panel",
			private: false,
			right: "16 days left",
			title: "Season 1",
		});
		expect(res.card?.blocks.map((b) => b.type)).toEqual([
			"tiles",
			"progress",
			"rows",
		]);
		expect(res.embed?.description).toContain("Your rank **\\#12**");
		expect(res.embed?.description).toContain("1,380 / 4,200 XP");
		expect(res.embed?.description).toContain("level 30 season badge");
		// Names from players are plain text.
		expect(res.embed?.description).not.toContain("[x](https://e.x)");
		expect(res.buttons).toEqual([
			expect.objectContaining({ url: `${SITE}/leaderboards/seasons` }),
		]);
	});

	test("shows the running battle pass and its next reward", async () => {
		const pass = {
			level: 4,
			maxLevel: 20,
			name: "Winter Pass",
			nextReward: { image: null, level: 5, name: "Gift Box" },
		};
		const res = await bot({
			season: () => Promise.resolve(season({ you: { ...YOU, pass } })),
		}).run("season");
		expect(res.embed?.description).toContain("Battle pass **4 / 20**");
		expect(res.embed?.description).toContain("Gift Box");
	});

	test("a private profile is answered privately", async () => {
		const res = await bot({
			season: () => Promise.resolve(season({ you: { ...YOU, private: true } })),
		}).run("season");
		expect(res.private).toBe(true);
		expect(res.card?.private).toBe(true);
	});

	test("without a link: the top players and how to link", async () => {
		const res = await bot({
			season: () => Promise.resolve(season({ you: null })),
		}).run("season", ID.nobody);
		expect(res.private).toBe(false);
		expect(res.card?.blocks.map((b) => b.type)).toEqual(["rows", "text"]);
		expect(res.embed?.description).toContain("/link");
	});

	test("no season: says so", async () => {
		const res = await bot({
			season: () => Promise.resolve({ season: null, top: [], you: null }),
		}).run("season");
		expect(res.card).toBeUndefined();
		expect(res.content).toContain("No season");
	});
});

describe("/servers", () => {
	test("lists the servers with people on them and a join button each", async () => {
		const res = await bot().run("servers");
		expect(res.card?.right).toBe("31 players online");
		// Bots do not count as players.
		expect(res.embed?.description).toContain("20 / 32");
		expect(res.embed?.description).toContain("Payload Badwater");
		expect(res.buttons.map((b) => b.url)).toEqual([
			`${SITE}/servers`,
			`${SITE}/api/servers/${SERVER_ID}/connect`,
		]);
		expect(res.buttons[1]?.label).toBe("Join Fixture x1000 Hong Kong");
	});

	test("never more than five buttons, labels within Discord's limit", async () => {
		const [one] = servers().servers;
		const many = Array.from({ length: 12 }, (_, i) => ({
			...(one as NonNullable<typeof one>),
			name: `Fixture server with a very long name number ${i}`,
		}));
		const res = await bot({
			servers: () => Promise.resolve(servers({ servers: many })),
		}).run("servers");
		expect(res.buttons).toHaveLength(5);
		for (const b of res.buttons) {
			expect(b.label.length).toBeLessThanOrEqual(80);
		}
		expect(res.card?.blocks[0]).toMatchObject({ type: "rows" });
	});

	test("nothing up, or not known: says which", async () => {
		const none = (statusKnown: boolean) =>
			bot({
				servers: () => Promise.resolve({ online: 0, servers: [], statusKnown }),
			}).run("servers");
		expect((await none(true)).content).toContain("No server is up");
		expect((await none(false)).content).toContain("not available");
	});
});
