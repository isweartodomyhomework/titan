// Staff side of the partner servers (titantf/titan#1146): register a server,
// hand its key to the server's admins (shown once), change its tier, pause,
// resume, rotate or revoke the key. Every change is in the staff log.
import { DomainError } from "@hype/contracts/errors";
import type {
	PartnerServerView,
	PartnerStatus,
	PartnerTier,
} from "@hype/contracts/partner-xp";
import { mongoose, PartnerServerModel } from "@hype/db";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { newPartnerKey } from "./keys";

interface PartnerServerDoc {
	_id: mongoose.Types.ObjectId;
	createdAt?: Date;
	keyHint?: string;
	lastReportAt?: Date | null;
	name: string;
	note?: string;
	pausedReason?: string;
	reports?: number;
	status: PartnerStatus;
	tier: PartnerTier;
	titanStaff?: boolean;
	xpPaid?: number;
}

export function toPartnerServerView(doc: PartnerServerDoc): PartnerServerView {
	return {
		createdAt: (doc.createdAt ?? doc._id.getTimestamp()).toISOString(),
		id: String(doc._id),
		keyHint: doc.keyHint ?? "",
		lastReportAt: doc.lastReportAt ? doc.lastReportAt.toISOString() : null,
		name: doc.name,
		note: doc.note ?? "",
		pausedReason: doc.pausedReason ?? "",
		reports: doc.reports ?? 0,
		status: doc.status,
		tier: doc.tier,
		titanStaff: doc.titanStaff ?? false,
		xpPaid: doc.xpPaid ?? 0,
	};
}

const notFound = () =>
	new DomainError(404, "NOT_FOUND", "Partner server not found");

export async function listPartnerServers(): Promise<PartnerServerView[]> {
	const rows = await PartnerServerModel.find({}, { keyHash: 0 })
		.sort({ createdAt: -1 })
		.limit(500)
		.lean<PartnerServerDoc[]>();
	return rows.map(toPartnerServerView);
}

export async function createPartnerServer(
	actor: StaffActor,
	input: { name: string; note?: string; tier?: PartnerTier }
): Promise<{ key: string; server: PartnerServerView }> {
	const _id = new mongoose.Types.ObjectId();
	const { key, keyHash, keyHint } = newPartnerKey(String(_id));
	const doc = await PartnerServerModel.create({
		_id,
		createdById: actor.id,
		keyHash,
		keyHint,
		name: input.name,
		note: input.note ?? "",
		tier: input.tier ?? "trial",
	});
	await logStaffAction(
		actor,
		`registered partner server "${input.name}" (${String(_id)})`
	);
	return {
		key,
		server: toPartnerServerView(doc.toObject() as PartnerServerDoc),
	};
}

export async function updatePartnerServer(
	actor: StaffActor,
	id: string,
	input: {
		note?: string;
		status?: "active" | "paused";
		tier?: PartnerTier;
		titanStaff?: boolean;
	}
): Promise<PartnerServerView> {
	const set: Record<string, unknown> = {};
	if (input.note !== undefined) {
		set.note = input.note;
	}
	if (input.tier) {
		set.tier = input.tier;
	}
	if (input.titanStaff !== undefined) {
		// titan's staff get (or lose) SourceMod admin there (#57).
		set.titanStaff = input.titanStaff;
	}
	if (input.status) {
		set.status = input.status;
		set.pausedReason = input.status === "paused" ? "Paused by staff" : "";
	}
	const doc = await PartnerServerModel.findOneAndUpdate(
		{ _id: id, status: { $ne: "revoked" } },
		{ $set: set },
		{ projection: { keyHash: 0 }, returnDocument: "after" }
	).lean<PartnerServerDoc>();
	if (!doc) {
		throw notFound();
	}
	const changes = Object.keys(set)
		.filter((k) => k !== "pausedReason")
		.map((k) => `${k}=${k === "note" ? "(changed)" : String(set[k])}`)
		.join(", ");
	await logStaffAction(
		actor,
		`changed partner server "${doc.name}" (${id}): ${changes || "nothing"}`
	);
	return toPartnerServerView(doc);
}

/** A new key for the server; the old one stops working at once. */
export async function rotatePartnerKey(
	actor: StaffActor,
	id: string
): Promise<{ key: string; server: PartnerServerView }> {
	const { key, keyHash, keyHint } = newPartnerKey(id);
	const doc = await PartnerServerModel.findOneAndUpdate(
		{ _id: id, status: { $ne: "revoked" } },
		{ $set: { keyHash, keyHint, keyIssuedAt: new Date() } },
		{ projection: { keyHash: 0 }, returnDocument: "after" }
	).lean<PartnerServerDoc>();
	if (!doc) {
		throw notFound();
	}
	await logStaffAction(
		actor,
		`rotated the key of partner server "${doc.name}" (${id})`
	);
	return { key, server: toPartnerServerView(doc) };
}

/** For good: the key is dead and the server can not be resumed. */
export async function revokePartnerServer(
	actor: StaffActor,
	id: string
): Promise<PartnerServerView> {
	const doc = await PartnerServerModel.findOneAndUpdate(
		{ _id: id },
		{ $set: { pausedReason: "Revoked by staff", status: "revoked" } },
		{ projection: { keyHash: 0 }, returnDocument: "after" }
	).lean<PartnerServerDoc>();
	if (!doc) {
		throw notFound();
	}
	await logStaffAction(actor, `revoked partner server "${doc.name}" (${id})`);
	return toPartnerServerView(doc);
}
