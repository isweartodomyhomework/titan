// Settings > Connections (legacy settings_connections): Steam, the account
// itself, and the Discord and GitHub accounts linked to it. Linking happens
// through Better Auth's /link-social; showing, the Contributor title choice
// and unlinking happen here, so they also refresh the in-game Contributor tag.
import { linkedProvidersEnabled } from "@hype/auth";
import {
	CONTRIBUTOR_TITLE_MODES,
	contributorTitleMode,
	LINKED_ACCOUNT_PROVIDERS,
	LINKED_ACCOUNT_SHOWN_BY_DEFAULT,
	type LinkedAccountProvider,
} from "@hype/contracts/linked-accounts";
import { AccountModel } from "@hype/db";
import { Hono } from "hono";
import { z } from "zod";

import { ENV } from "../../env.server";
import {
	type AppEnv,
	badRequest,
	currentUser,
	HttpError,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { checkRolesOfDiscord } from "../../services/discord-bot/role-nudge";
import { refreshGameTitles } from "../../services/titles/game-tag";
import { syncRoleTitlesSoon } from "../../services/titles/role-sync-soon";

/** Discord or GitHub; Steam is the account itself and never unlinks. */
const connectionParam = z.object({
	provider: z.enum(LINKED_ACCOUNT_PROVIDERS, {
		error: "Only Discord and GitHub links can change; Steam can't be unlinked",
	}),
});
const connectionsLimit = rateLimit({
	key: "core.connections",
	max: 30,
	windowMs: 10 * 60_000,
});

export const connectionsRoutes = new Hono<AppEnv>()
	/**
	 * GET /api/core/settings/connections → Steam (permanent) and the linked
	 * Discord and GitHub accounts. A provider without OAuth keys on this server
	 * is reported as not enabled (the page hides its row unless already linked).
	 */
	.get("/connections", requireUser, async (c) => {
		const user = currentUser(c);
		const accounts = await AccountModel.find({ userId: user.id })
			.select({
				accountId: 1,
				contributions: 1,
				contributionsSyncedAt: 1,
				contributorTitle: 1,
				createdAt: 1,
				providerId: 1,
				showOnProfile: 1,
				username: 1,
			})
			.lean();
		const enabled = linkedProvidersEnabled(ENV);
		const linked = (provider: LinkedAccountProvider) => {
			const row = accounts.find((a) => a.providerId === provider);
			return row
				? {
						row,
						view: {
							accountId: row.accountId,
							linkedAt: row.createdAt.toISOString(),
							showOnProfile:
								row.showOnProfile ?? LINKED_ACCOUNT_SHOWN_BY_DEFAULT[provider],
							username: row.username ?? null,
						},
					}
				: null;
		};
		const discord = linked("discord");
		const github = linked("github");
		const steam = accounts.find((a) => a.providerId === "steam");
		return c.json({
			discord: discord?.view ?? null,
			discordEnabled: enabled.discord,
			github: github
				? {
						...github.view,
						contributions: (github.row.contributions ?? []).map((r) => ({
							commits: r.commits,
							repo: r.repo,
						})),
						contributorTitle: contributorTitleMode(github.row.contributorTitle),
						syncedAt: github.row.contributionsSyncedAt?.toISOString() ?? null,
					}
				: null,
			githubEnabled: enabled.github,
			steam: {
				linkedAt: steam?.createdAt.toISOString() ?? null,
				steamId:
					(user.steamId as string | undefined) ?? steam?.accountId ?? null,
			},
		});
	})
	/**
	 * PATCH /api/core/settings/connections/:provider { showOnProfile?,
	 * contributorTitle? } → show or hide a linked Discord or GitHub account on
	 * the public profile; on GitHub also where a Contributor wears the title.
	 */
	.patch(
		"/connections/:provider",
		describe({
			description:
				"Show or hide a linked Discord or GitHub account on your public profile. On GitHub, contributorTitle sets where a Contributor wears the title: auto (when no other title is held), always, or off. Hiding the GitHub account also hides the Contributor badge on the profile. Send at least one field. 404 when that account is not linked.",
			errors: [{ code: "NOT_LINKED", status: 404 }],
			response: z.object({
				contributorTitle: z.enum(CONTRIBUTOR_TITLE_MODES).optional(),
				showOnProfile: z.boolean(),
			}),
			summary: "Change how a linked account shows",
			tags: ["core"],
		}),
		requireUser,
		connectionsLimit,
		validate("param", connectionParam),
		validate(
			"json",
			z
				.object({
					contributorTitle: z.enum(CONTRIBUTOR_TITLE_MODES).optional(),
					showOnProfile: z.boolean().optional(),
				})
				.strict()
		),
		async (c) => {
			const user = currentUser(c);
			const { provider } = c.req.valid("param");
			const { contributorTitle, showOnProfile } = c.req.valid("json");
			if (contributorTitle === undefined && showOnProfile === undefined) {
				throw badRequest("Nothing to change");
			}
			if (contributorTitle !== undefined && provider !== "github") {
				throw badRequest("Only a GitHub link has a Contributor title");
			}
			const row = await AccountModel.findOneAndUpdate(
				{ providerId: provider, userId: user.id },
				{
					$set: {
						...(contributorTitle === undefined ? {} : { contributorTitle }),
						...(showOnProfile === undefined ? {} : { showOnProfile }),
					},
				},
				{ returnDocument: "after" }
			)
				.select({ contributorTitle: 1, showOnProfile: 1 })
				.lean();
			if (!row) {
				throw new HttpError(404, "NOT_LINKED", "This account is not linked");
			}
			if (contributorTitle !== undefined) {
				// The chat tag in game follows the choice at once.
				await refreshGameTitles([user.steamId as string | undefined]);
			}
			return c.json({
				...(provider === "github"
					? { contributorTitle: contributorTitleMode(row.contributorTitle) }
					: {}),
				showOnProfile:
					row.showOnProfile ?? LINKED_ACCOUNT_SHOWN_BY_DEFAULT[provider],
			});
		}
	)
	/**
	 * DELETE /api/core/settings/connections/:provider → unlink Discord or
	 * GitHub. Steam is the account and can never be unlinked (400). Unlinking
	 * GitHub removes the Contributor badge and its chat tag at once.
	 */
	.delete(
		"/connections/:provider",
		describe({
			description:
				"Unlink a Discord or GitHub account. Steam can never be unlinked. Unlinking GitHub removes the Contributor badge. Unlinking what is not linked changes nothing.",
			response: z.object({ removed: z.boolean() }),
			summary: "Unlink an account",
			tags: ["core"],
		}),
		requireUser,
		connectionsLimit,
		validate("param", connectionParam),
		async (c) => {
			const user = currentUser(c);
			const { provider } = c.req.valid("param");
			const result = await AccountModel.findOneAndDelete({
				providerId: provider,
				userId: user.id,
			})
				.select({ accountId: 1, contributions: 1 })
				.lean();
			if (provider === "github" && (result?.contributions?.length ?? 0) > 0) {
				await refreshGameTitles([user.steamId as string | undefined]);
				// The Contributor title (#945) goes with the link.
				syncRoleTitlesSoon(user.id);
			}
			// The bot takes the Titan+ role and the others back on its next round.
			if (provider === "discord" && result?.accountId) {
				await checkRolesOfDiscord(result.accountId);
			}
			return c.json({ removed: result !== null });
		}
	);
