// /help: every command of the bot with what it does, straight from the
// definitions Discord gets (definitions.ts), so the list never goes stale.
import type { Command, CommandContext } from "../context";
import { COMMAND_DEFINITIONS } from "../definitions";
import { linkButtons, reply } from "../interaction";

export const helpCommand =
	(ctx: CommandContext): Command =>
	async () =>
		reply(
			{
				components: [
					linkButtons(
						[ctx.siteName, ctx.site("/")],
						["Link my accounts", ctx.settingsUrl]
					),
				],
				embeds: [
					{
						color: ctx.color,
						description: [
							...COMMAND_DEFINITIONS.map(
								(c) => `**/${c.name}** · ${c.description}`
							),
							"",
							`The commands about you need your Discord linked to Steam: ${ctx.howToLink}`,
						].join("\n"),
						title: `${ctx.siteName} bot commands`,
					},
				],
			},
			true
		);
