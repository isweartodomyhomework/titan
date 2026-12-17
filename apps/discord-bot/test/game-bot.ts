// The bot on the fixture backend, for the game command tests: run a command
// and read back the reply's card, embed, buttons and privacy.
import type { Backend } from "../src/backend";
import type { PanelSpec } from "../src/cards/panel";
import { createCommands } from "../src/commands";
import { interactionSchema } from "../src/interaction";
import { command, fakeBackend, ID } from "./fixtures";
import { NOW } from "./game-fixtures";

export const SITE = "https://hype.example.com";
const EPHEMERAL = 64;

export function bot(over: Partial<Backend> = {}) {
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
