// What the titan.tf <-> community Discord ban sync does (#1361), worked out
// from both sides' current bans with no I/O (./sync.ts loads and acts).
//
// - Site to Discord: an active ban for every server (not one limited to some
//   game servers) bans the Discord account linked to the titan account, with
//   the site reason after SITE_PREFIX. When no such ban is left (lifted or run
//   out), the Discord ban with that prefix is lifted. A ban Discord already
//   got once is not put back when a Discord moderator lifts it.
// - Discord to site: a Discord ban without the prefix, of a Discord account
//   linked to a titan account, becomes a site ban for every server (origin
//   "discord"). A Discord unban lifts only those rows; lifting such a row on
//   the site lifts the Discord ban.
// - Loop guard: the prefix marks Discord bans the site made (never brought
//   back to the site), and `origin: "discord"` marks site bans Discord made
//   (never sent to Discord). Honeypot bans (spam bots, often stolen Discord
//   accounts) stay on Discord.

export const SITE_PREFIX = "[titan.tf] ";
/** The reason the community bot's honeypot gives (apps/discord-bot honeypot.ts). */
export const HONEYPOT_PREFIX = "Honeypot:";

/** An active site ban for every server that did not come from Discord. */
export interface SiteBan {
	banId: string;
	/** When Discord got this ban, and on which account. */
	discordBannedAt: Date | null;
	discordUserId: string | null;
	expiresAt: Date | null;
	reason: string;
	/** The banned titan account (null: the SteamID never signed in). */
	userId: string | null;
}

/** A site ban made from a Discord ban. */
export interface DiscordOriginBan {
	active: boolean;
	banId: string;
	createdAt: Date;
	discordLiftedAt: Date | null;
	discordUserId: string;
}

export interface LinkedAccount {
	discordId: string;
	steamId: string;
	userId: string;
}

export interface SyncState {
	/** Discord user id -> ban reason, every ban of the community server. */
	discordBans: ReadonlyMap<string, string>;
	discordOrigin: readonly DiscordOriginBan[];
	/** Titan accounts with Discord linked, by Discord id and by user id. */
	linkByDiscord: ReadonlyMap<string, LinkedAccount>;
	linkByUser: ReadonlyMap<string, LinkedAccount>;
	siteBans: readonly SiteBan[];
}

interface ActionBase {
	/** The site bans the action is about (none for a lone Discord unban). */
	banIds: string[];
	discordId: string;
}

/**
 * - discord-ban: ban on Discord for these site bans, then mark them sent.
 * - mark-sent: Discord already has our ban; only mark these site bans sent.
 * - discord-unban: lift a Discord ban, the site ban behind it is gone.
 * - site-ban: make a site ban from a Discord ban.
 * - site-lift: lift the site bans made from a Discord ban Discord lifted.
 */
export type SyncAction =
	| (ActionBase & { kind: "discord-ban"; reason: string })
	| (ActionBase & { kind: "mark-sent" })
	| (ActionBase & {
			kind: "discord-unban";
			why: "site-ban-ended" | "site-lifted";
	  })
	| (ActionBase & { kind: "site-ban"; link: LinkedAccount; reason: string })
	| (ActionBase & { kind: "site-lift" });

export const isSiteMade = (reason: string): boolean =>
	reason.startsWith(SITE_PREFIX);

/** The Discord ban reason of a site ban: prefix, reason, and its end if timed. */
export function discordReason(ban: Pick<SiteBan, "expiresAt" | "reason">) {
	const until = ban.expiresAt
		? ` (until ${ban.expiresAt.toISOString().slice(0, 10)})`
		: "";
	return `${SITE_PREFIX}${ban.reason.trim() || "Banned on titan.tf"}${until}`;
}

/** The site ban reason of a Discord ban. */
export const siteReason = (discordReasonText: string): string =>
	`Discord: ${discordReasonText.trim() || "banned in the community Discord"}`;

/** The longest site ban first: permanent, then the latest end. */
const longest = (a: SiteBan, b: SiteBan) =>
	(b.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY) -
	(a.expiresAt?.getTime() ?? Number.POSITIVE_INFINITY);

/** Discord id -> the active site bans that should hold it banned. */
export function wantedOnDiscord(state: SyncState): Map<string, SiteBan[]> {
	const wanted = new Map<string, SiteBan[]>();
	const add = (discordId: string, ban: SiteBan) => {
		const list = wanted.get(discordId) ?? [];
		if (!list.includes(ban)) {
			list.push(ban);
		}
		wanted.set(discordId, list);
	};
	for (const ban of state.siteBans) {
		const linked = ban.userId ? state.linkByUser.get(ban.userId) : undefined;
		if (linked) {
			add(linked.discordId, ban);
		}
		if (ban.discordUserId) {
			add(ban.discordUserId, ban);
		}
	}
	return wanted;
}

function siteToDiscord(state: SyncState, wanted: Map<string, SiteBan[]>) {
	const actions: SyncAction[] = [];
	for (const [discordId, bans] of wanted) {
		const sentHere = (b: SiteBan) =>
			b.discordBannedAt !== null && b.discordUserId === discordId;
		const fresh = bans.filter((b) => !sentHere(b));
		const current = state.discordBans.get(discordId);
		if (fresh.length === 0 || (current !== undefined && !isSiteMade(current))) {
			// Nothing new, or Discord banned them itself (that ban stays its own).
			continue;
		}
		const banIds = fresh.map((b) => b.banId);
		if (current === undefined) {
			const [top] = [...fresh].sort(longest);
			if (top) {
				actions.push({
					banIds,
					discordId,
					kind: "discord-ban",
					reason: discordReason(top),
				});
			}
		} else {
			actions.push({ banIds, discordId, kind: "mark-sent" });
		}
	}
	return actions;
}

/** The newest site ban made from each Discord account's ban, and the active ones. */
function originByDiscord(rows: readonly DiscordOriginBan[]) {
	const latest = new Map<string, DiscordOriginBan>();
	const active = new Map<string, string[]>();
	for (const row of rows) {
		const seen = latest.get(row.discordUserId);
		if (!seen || seen.createdAt.getTime() < row.createdAt.getTime()) {
			latest.set(row.discordUserId, row);
		}
		if (row.active) {
			active.set(row.discordUserId, [
				...(active.get(row.discordUserId) ?? []),
				row.banId,
			]);
		}
	}
	return { active, latest };
}

function discordToSite(
	state: SyncState,
	wanted: Map<string, SiteBan[]>,
	origin: ReturnType<typeof originByDiscord>
) {
	const actions: SyncAction[] = [];
	for (const [discordId, reason] of state.discordBans) {
		if (isSiteMade(reason)) {
			if (!wanted.has(discordId)) {
				actions.push({
					banIds: [],
					discordId,
					kind: "discord-unban",
					why: "site-ban-ended",
				});
			}
			continue;
		}
		if (reason.startsWith(HONEYPOT_PREFIX) || origin.active.has(discordId)) {
			continue;
		}
		const last = origin.latest.get(discordId);
		if (last && !last.discordLiftedAt) {
			// The site ban made from this Discord ban was lifted on the site.
			actions.push({
				banIds: [last.banId],
				discordId,
				kind: "discord-unban",
				why: "site-lifted",
			});
			continue;
		}
		const link = state.linkByDiscord.get(discordId);
		if (link) {
			actions.push({ banIds: [], discordId, kind: "site-ban", link, reason });
		}
	}
	return actions;
}

/** Everything the sync should do now, in a stable order. */
export function planSync(state: SyncState): SyncAction[] {
	const wanted = wantedOnDiscord(state);
	const origin = originByDiscord(state.discordOrigin);
	const actions = [
		...siteToDiscord(state, wanted),
		...discordToSite(state, wanted, origin),
	];
	// An empty ban list is more likely a bad read than a server with no bans:
	// never lift site bans on it.
	if (state.discordBans.size > 0) {
		for (const [discordId, banIds] of origin.active) {
			if (!state.discordBans.has(discordId)) {
				actions.push({ banIds, discordId, kind: "site-lift" });
			}
		}
	}
	return actions;
}
