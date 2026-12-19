// Staff move the end of the running season (#872). The stored `endsAt` is
// authoritative: the rollover job freezes and pays a season only once that
// end has passed, and the next season starts where it ends (clock.ts). Only
// the latest season, still active and not yet ended, can move, and only to a
// later instant than now.
import type { SeasonDto } from "@hype/contracts/progression";
import { SeasonModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { badRequest, conflict, notFound } from "../../../lib/errors";
import { logStaffAction, type StaffActor } from "../../admin/logs";
import { clearCache } from "../../stats/cache";
import { seasonByNumber, toSeasonDto } from "./seasons";

/** The longest a season can run, start to end. */
export const SEASON_MAX_MS = 366 * 86_400_000;

export async function setSeasonEnd(
	number: number,
	endsAt: Date,
	actor: StaffActor,
	reason: string,
	now: Date = new Date()
): Promise<SeasonDto> {
	if (Number.isNaN(endsAt.getTime())) {
		throw badRequest("The new end is not a date");
	}
	const result = await withTransaction(async (session) => {
		const season = await seasonByNumber(number, session);
		if (!season) {
			throw notFound("Season not found");
		}
		if (season.status !== "active" || now >= season.endsAt) {
			throw conflict(`${season.name} has ended: its end can no longer move`);
		}
		const later = await SeasonModel.exists({ number: { $gt: number } }).session(
			session
		);
		if (later) {
			throw conflict(`A season after ${season.name} has already opened`);
		}
		if (endsAt <= now) {
			throw badRequest("The new end must be in the future");
		}
		if (endsAt <= season.startsAt) {
			throw badRequest("The new end must be after the season starts");
		}
		if (endsAt.getTime() - season.startsAt.getTime() > SEASON_MAX_MS) {
			throw badRequest("A season can run for one year at most");
		}
		await SeasonModel.updateOne(
			{ number, status: "active" },
			{ $set: { endsAt } },
			{ session }
		);
		await logStaffAction(
			actor,
			`moved the end of ${season.name} from ${season.endsAt.toISOString()} to ${endsAt.toISOString()} (${reason})`,
			{ session }
		);
		return toSeasonDto({ ...season, endsAt });
	});
	clearCache("seasons:");
	return result;
}
