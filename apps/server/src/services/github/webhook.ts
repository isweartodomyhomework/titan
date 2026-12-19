// The GitHub webhook of the Contributor badge (routes/github.ts): a merged
// pull request gives its author the badge at once instead of at the next
// 6-hour sync (./contributors.ts).
//
// What is trusted and why:
// - Only a body whose X-Hub-Signature-256 matches HMAC-SHA256 of the raw bytes
//   with GITHUB_WEBHOOK_SECRET is read at all (constant-time compare).
// - A delivery is taken once. GitHub signs the body only, not the
//   X-GitHub-Delivery header, so a replay is caught by the delivery id and by
//   the sha256 of the body (both unique in GithubWebhookDeliveryModel), and a
//   merge older than the 7 days those rows are kept is refused by its date.
// - From the body only a merged pull request into the default branch of a
//   public, non-fork repository of the organisation counts, and only for a
//   GitHub account a player has already linked (numeric user id).
//
// GitHub's contributors list (what the sync reads) can trail a merge by hours,
// so the badge written here is held for a day: the sync does not take it away
// before then (CONTRIBUTION_HOLD_MS).
import { createHmac } from "node:crypto";

import { CONTRIBUTOR_GITHUB_ORG } from "@hype/contracts/linked-accounts";
import { AccountModel, GithubWebhookDeliveryModel, UserModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { z } from "zod";

import { logEvent } from "../../lib/request-log";
import { refreshGameTitles } from "../titles/game-tag";
import { syncRoleTitlesSoon } from "../titles/role-sync-soon";
import { hexEqual, sha256Hex } from "../tradebot/signing";

/** Shorter secrets are refused: the webhook stays off. */
export const WEBHOOK_SECRET_MIN_LENGTH = 32;
/** How long a badge given by a merge is safe from a sync that cannot see it yet. */
export const CONTRIBUTION_HOLD_MS = 24 * 60 * 60_000;
/** Deliveries are remembered for 7 days (the model's TTL): older merges are refused. */
export const MAX_MERGE_AGE_MS = 7 * 24 * 60 * 60_000;

const SIGNATURE_RE = /^sha256=([0-9a-f]{64})$/;

/** The secret when it is usable, else null (webhook off). */
export const usableWebhookSecret = (secret: string | undefined) =>
	secret && secret.length >= WEBHOOK_SECRET_MIN_LENGTH ? secret : null;

export const signGithubBody = (secret: string, rawBody: string): string =>
	`sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;

/** X-Hub-Signature-256 against the raw body, in constant time. */
export function githubSignatureValid(
	secret: string,
	rawBody: string,
	header: string | undefined
): boolean {
	const given = header?.match(SIGNATURE_RE)?.[1];
	// A malformed header is still compared, so it takes the same time.
	const expected = signGithubBody(secret, rawBody).slice("sha256=".length);
	return hexEqual(given ?? "0".repeat(64), expected) && Boolean(given);
}

/**
 * Remember a delivery. False when its id or its exact body was taken before
 * (a redelivery or a replay): the caller answers without acting again.
 */
export async function takeDelivery(
	deliveryId: string,
	event: string,
	rawBody: string
): Promise<boolean> {
	try {
		await GithubWebhookDeliveryModel.create({
			bodyHash: sha256Hex(rawBody),
			deliveryId,
			event,
		});
		return true;
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	}
}

/** Forget a delivery whose handling failed, so GitHub's redelivery is taken. */
export const releaseDelivery = (deliveryId: string) =>
	GithubWebhookDeliveryModel.deleteOne({ deliveryId });

const REPO_NAME_RE = /^[A-Za-z0-9._-]{1,100}$/;

/** The few fields read from a `pull_request` event; everything else is ignored. */
const pullRequestEvent = z.object({
	action: z.string(),
	pull_request: z.object({
		base: z.object({ ref: z.string() }),
		merged: z.boolean().nullish(),
		merged_at: z.string().nullish(),
		user: z.object({ id: z.number().int().positive() }).nullish(),
	}),
	repository: z.object({
		default_branch: z.string(),
		fork: z.boolean(),
		name: z.string().regex(REPO_NAME_RE),
		owner: z.object({ login: z.string() }),
		private: z.boolean(),
	}),
});

export type WebhookOutcome =
	/** A linked player's merge: the badge is written. */
	| "recorded"
	/** A real merge, but nobody here has linked that GitHub account. */
	| "not_linked"
	/** Signed, but not something the badge is given for. */
	| "ignored";

/** Whether this event is a fresh merge into a public repository of ours. */
function countedMerge(
	payload: unknown,
	now: Date
): { githubId: string; repo: string } | null {
	const parsed = pullRequestEvent.safeParse(payload);
	if (!parsed.success) {
		return null;
	}
	const { action, pull_request: pr, repository: repo } = parsed.data;
	const mergedAt = pr.merged_at ? Date.parse(pr.merged_at) : Number.NaN;
	const ours =
		repo.owner.login.toLowerCase() === CONTRIBUTOR_GITHUB_ORG.toLowerCase();
	if (
		!(
			action === "closed" &&
			pr.merged === true &&
			pr.user &&
			ours &&
			!repo.private &&
			!repo.fork &&
			pr.base.ref === repo.default_branch &&
			Number.isFinite(mergedAt) &&
			now.getTime() - mergedAt <= MAX_MERGE_AGE_MS
		)
	) {
		return null;
	}
	return {
		githubId: String(pr.user.id),
		// GitHub's own spelling, the same the sync stores (full_name).
		repo: `${repo.owner.login}/${repo.name}`,
	};
}

/**
 * Act on a verified `pull_request` event. Writes only to the GitHub account
 * row a player linked themselves; never creates a link.
 */
export async function handlePullRequestEvent(
	payload: unknown,
	now = new Date()
): Promise<WebhookOutcome> {
	const merge = countedMerge(payload, now);
	if (!merge) {
		return "ignored";
	}
	const account = await AccountModel.findOne({
		accountId: merge.githubId,
		providerId: "github",
	})
		.select({ contributions: 1, userId: 1 })
		.lean();
	if (!account) {
		return "not_linked";
	}
	const before = account.contributions ?? [];
	const held = {
		contributionsHeldUntil: new Date(now.getTime() + CONTRIBUTION_HOLD_MS),
	};
	if (before.some((row) => row.repo === merge.repo)) {
		await AccountModel.updateOne({ _id: account._id }, { $set: held });
		return "recorded";
	}
	// The sync replaces this with the real commit count once GitHub lists it.
	await AccountModel.updateOne(
		{ _id: account._id },
		{
			$push: { contributions: { commits: 1, repo: merge.repo } },
			$set: held,
		}
	);
	if (before.length === 0) {
		const user = await UserModel.findById(account.userId, {
			steamId: 1,
		}).lean<{ steamId?: string }>();
		await refreshGameTitles([user?.steamId], now);
		// The first merge brings the Contributor title (#945).
		syncRoleTitlesSoon(account.userId);
	}
	logEvent("info", {
		action: "github.webhook_contribution",
		repo: merge.repo,
		userId: String(account.userId),
	});
	return "recorded";
}
