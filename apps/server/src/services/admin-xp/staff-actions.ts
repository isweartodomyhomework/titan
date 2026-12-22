// "Recent actions" of a staff member's Staff profile view (#1333): their staff
// actions from the Team levels ledger (one grant row per action, 0 XP when a
// cap or the same-target rule applied), newest first, 20 a page, filtered by
// kind, with who each action was on. Staff only (routes/admin/staff-profile.ts).
import type { AdminXpSource } from "@hype/contracts/admin-xp";
import {
	STAFF_ACTION_FILTER_SOURCES,
	STAFF_PAGE_SIZE,
	type StaffActionFilter,
	type StaffActionPage,
	type StaffActionRow,
	type StaffActionTarget,
} from "@hype/contracts/staff-profile";
import { AdminXpEventModel, mongoose, ProfileModel } from "@hype/db";

import { STAFF_ACTION_SOURCES } from "./staff-profile";
import { parseCursor } from "./summary";

type ObjectId = mongoose.Types.ObjectId;

const STEAM_ID64 = /^\d{17}$/;
/**
 * Ticket numbers in ledger source ids: "123" (a closed report or ticket) or
 * "ticket:123:<staff>" (an appeal decided on a ticket). Server issue ids are
 * GitHub issue numbers, so those never lead to a ticket.
 */
const TICKET_ID = /^(?:ticket:)?(\d+)(?::|$)/;
const TICKET_SOURCES = new Set<AdminXpSource>(["appeal", "report"]);

interface ActionDoc {
	_id: ObjectId;
	createdAt: Date;
	reason?: string | null;
	revokedAt?: Date | null;
	source: AdminXpSource;
	sourceId: string;
	target?: string | null;
	where?: string | null;
}

interface ProfileDoc {
	avatar?: string | null;
	name?: string | null;
	steamId: string;
	userId: ObjectId;
}

/** Names and faces of the targets (a user id or a SteamID64 each). */
async function targetsOf(
	keys: string[]
): Promise<Map<string, StaffActionTarget>> {
	const userIds = keys
		.filter((k) => !STEAM_ID64.test(k) && mongoose.Types.ObjectId.isValid(k))
		.map((k) => new mongoose.Types.ObjectId(k));
	const steamIds = keys.filter((k) => STEAM_ID64.test(k));
	const found = new Map<string, StaffActionTarget>();
	if (userIds.length === 0 && steamIds.length === 0) {
		return found;
	}
	const profiles = await ProfileModel.find(
		{ $or: [{ userId: { $in: userIds } }, { steamId: { $in: steamIds } }] },
		{ avatar: 1, name: 1, steamId: 1, userId: 1 }
	).lean<ProfileDoc[]>();
	for (const p of profiles) {
		const target: StaffActionTarget = {
			avatar: p.avatar ?? "",
			name: p.name || p.steamId,
			steamId: p.steamId,
			userId: String(p.userId),
		};
		found.set(String(p.userId), target);
		found.set(p.steamId, target);
	}
	return found;
}

/** Where a row leads: the ticket, else the player's staff page or profile. */
function hrefOf(
	doc: ActionDoc,
	target: StaffActionTarget | null
): string | null {
	if (TICKET_SOURCES.has(doc.source)) {
		const ticket = TICKET_ID.exec(doc.sourceId);
		if (ticket) {
			return `/admin/support/tickets/${ticket[1]}`;
		}
	}
	if (target?.userId) {
		return `/admin/users/${target.userId}`;
	}
	return target?.steamId ? `/u/${target.steamId}` : null;
}

function targetOf(
	key: string | null | undefined,
	found: Map<string, StaffActionTarget>
): StaffActionTarget | null {
	if (!key) {
		return null;
	}
	const known = found.get(key);
	if (known) {
		return known;
	}
	// A player who never signed in: only their SteamID64 is known.
	return STEAM_ID64.test(key)
		? { avatar: "", name: key, steamId: key, userId: null }
		: null;
}

/** One page of a staff member's actions, newest first. */
export async function staffActionsOf(
	userId: ObjectId,
	{ cursor, type = "all" }: { cursor?: string; type?: StaffActionFilter } = {}
): Promise<StaffActionPage> {
	const sources =
		type === "all" ? STAFF_ACTION_SOURCES : STAFF_ACTION_FILTER_SOURCES[type];
	const after = parseCursor(cursor);
	const page = after
		? {
				$or: [
					{ createdAt: { $lt: after.at } },
					{ _id: { $lt: after.id }, createdAt: after.at },
				],
			}
		: {};
	const docs = await AdminXpEventModel.find(
		{ kind: "grant", source: { $in: sources }, userId, ...page },
		{
			createdAt: 1,
			reason: 1,
			revokedAt: 1,
			source: 1,
			sourceId: 1,
			target: 1,
			where: 1,
		}
	)
		.sort({ createdAt: -1, _id: -1 })
		.limit(STAFF_PAGE_SIZE + 1)
		.lean<ActionDoc[]>();
	const rows = docs.slice(0, STAFF_PAGE_SIZE);
	const found = await targetsOf([
		...new Set(rows.flatMap((d) => (d.target ? [d.target] : []))),
	]);
	const items = rows.map((doc): StaffActionRow => {
		const target = targetOf(doc.target, found);
		return {
			createdAt: doc.createdAt.toISOString(),
			href: hrefOf(doc, target),
			id: String(doc._id),
			reason: doc.reason ?? "",
			revoked: Boolean(doc.revokedAt),
			source: doc.source,
			target,
			where: doc.where || "Website",
		};
	});
	const last = rows.at(-1);
	return {
		items,
		nextCursor:
			docs.length > STAFF_PAGE_SIZE && last
				? `${last.createdAt.getTime()}_${String(last._id)}`
				: null,
	};
}
