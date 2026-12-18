// What the Discord presence service asks for the community server: which
// members should have which roles, and credits for activity. Mounted under
// /api/discord/bot behind the bot's token (./discord.ts). Both answer
// enabled false, and do nothing, until their setting is there
// (services/discord-bot/community-settings.ts). Discord ids travel in bodies
// only, so no URL or request log names a member.
import { Hono } from "hono";
import { z } from "zod";

import { ENV } from "../env.server";
import { type AppEnv, validate } from "../lib/http";
import { logEvent } from "../lib/request-log";
import { describe } from "../lib/route-meta";
import { payActivity } from "../services/discord-bot/activity-credits";
import {
	managedRoles,
	parseActivityRates,
	parseRoleRules,
} from "../services/discord-bot/community-settings";
import { dueMembers, recordRoleCheck } from "../services/discord-bot/role-sync";

const snowflake = z.string().regex(/^\d{15,22}$/);
/** Members one activity report may name. */
const MAX_USERS = 200;

const roleSetting = parseRoleRules(ENV.DISCORD_ROLE_RULES);
const rateSetting = parseActivityRates(ENV.DISCORD_ACTIVITY_CREDITS);
const roleRules = "value" in roleSetting ? roleSetting.value : null;
const activityRates = "value" in rateSetting ? rateSetting.value : null;

/** The role sync is on (routes/discord.ts tells it about unlinks then). */
export const rolesEnabled = roleRules !== null;

/** Boot warnings for a setting that was refused. Never holds its value. */
export function reportDiscordCommunityConfig(): void {
	for (const [name, setting] of [
		["DISCORD_ROLE_RULES", roleSetting],
		["DISCORD_ACTIVITY_CREDITS", rateSetting],
	] as const) {
		if ("problem" in setting) {
			logEvent("warn", {
				action: "discord.config",
				message: `${name} is off: ${setting.problem}`,
			});
		}
	}
}

const rolesDueSchema = z.object({
	enabled: z.boolean(),
	managed: z.array(z.string()).describe("Every role the bot looks after"),
	members: z.array(
		z.object({
			discordId: z.string(),
			roles: z.array(z.string()).describe("The managed roles to have"),
		})
	),
});

export const discordCommunityRoutes = (auth: string) =>
	new Hono<AppEnv>()
		.post(
			"/roles/due",
			describe({
				description: `${auth} Up to 25 members whose roles are to be compared with Discord now, with the roles each should have. A member without any is to lose every managed role. They stay due until reported. enabled is false while no role rules are set.`,
				response: rolesDueSchema,
				summary: "Members whose Discord roles are due for a check",
				tags: ["discord"],
			}),
			async (c) =>
				c.json(
					roleRules
						? {
								enabled: true,
								managed: managedRoles(roleRules),
								members: await dueMembers(roleRules),
							}
						: { enabled: false, managed: [], members: [] }
				)
		)
		.post(
			"/roles/report",
			describe({
				description: `${auth} Reports one member: ok (roles are as they should be), absent (not in the server) or failed (Discord refused), and how many managed roles they hold now.`,
				response: z.object({ enabled: z.boolean() }),
				summary: "Report one member's Discord role check",
				tags: ["discord"],
			}),
			validate(
				"json",
				z.object({
					discordId: snowflake,
					held: z.number().int().min(0).max(250),
					outcome: z.enum(["ok", "absent", "failed"]),
				})
			),
			async (c) => {
				if (roleRules) {
					await recordRoleCheck(roleRules, c.req.valid("json"));
				}
				return c.json({ enabled: roleRules !== null });
			}
		)
		.post(
			"/activity",
			describe({
				description: `${auth} Credits for the members who wrote in the server in one five minute slot (slot = unix time / 300, rounded down). Each slot pays a linked player once, up to the daily cap; a slot more than an hour old pays nothing. credited is how many players got credits. enabled is false while no rates are set.`,
				response: z.object({ credited: z.number(), enabled: z.boolean() }),
				summary: "Credits for activity in the Discord server",
				tags: ["discord"],
			}),
			validate(
				"json",
				z.object({
					slot: z.number().int().positive(),
					users: z.array(snowflake).min(1).max(MAX_USERS),
				})
			),
			async (c) => {
				const { slot, users } = c.req.valid("json");
				return c.json({
					credited: activityRates
						? await payActivity(activityRates, slot, users)
						: 0,
					enabled: activityRates !== null,
				});
			}
		);
