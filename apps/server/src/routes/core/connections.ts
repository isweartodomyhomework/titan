// Settings > Connections (legacy settings_connections): Steam, the account
// itself, and the Discord and GitHub accounts linked to it. Linking happens
// through Better Auth's /link-social; showing and unlinking happen here, so an
// unlink also refreshes the in-game Contributor tag.
import { linkedProvidersEnabled } from "@hype/auth";
import {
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
	currentUser,
	HttpError,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { describe } from "../../lib/route-meta";
import { refreshGameTitles } from "../../services/titles/game-tag";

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
	 * PATCH /api/core/settings/connections/:provider { showOnProfile } → show or
	 * hide a linked Discord or GitHub account on the public profile.
	 */
	.patch(
		"/connections/:provider",
		describe({
			description:
				"Show or hide a linked Discord or GitHub account on your public profile. 404 when that account is not linked.",
			errors: [{ code: "NOT_LINKED", status: 404 }],
			response: z.object({ showOnProfile: z.boolean() }),
			summary: "Show a linked account on your profile",
			tags: ["core"],
		}),
		requireUser,
		connectionsLimit,
		validate("param", connectionParam),
		validate("json", z.object({ showOnProfile: z.boolean() }).strict()),
		async (c) => {
			const user = currentUser(c);
			const { provider } = c.req.valid("param");
			const { showOnProfile } = c.req.valid("json");
			const result = await AccountModel.updateOne(
				{ providerId: provider, userId: user.id },
				{ $set: { showOnProfile } }
			);
			if (result.matchedCount === 0) {
				throw new HttpError(404, "NOT_LINKED", "This account is not linked");
			}
			return c.json({ showOnProfile });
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
				.select({ contributions: 1 })
				.lean();
			if (provider === "github" && (result?.contributions?.length ?? 0) > 0) {
				await refreshGameTitles([user.steamId as string | undefined]);
			}
			return c.json({ removed: result !== null });
		}
	);
