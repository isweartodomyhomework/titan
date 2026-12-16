import { guildLevel } from "@hype/contracts/guilds-rules";
import type { GuildHq, HqActions } from "../types";
import { ActivityLog } from "./activity-log";
import { canLead } from "./contracts-section";
import {
	activityBeside,
	panelPlacement,
	type ShownPanels,
} from "./hq-placement";
import { LevelCard } from "./level-card";
import { MemberRoster } from "./member-roster";
import { weekMembers } from "./member-week";
import { MembersBoard } from "./members-board";
import { OfficerTools } from "./officer-tools";
import { RivalCard } from "./rival-card";
import { TrophyShelf } from "./trophy-shelf";

/**
 * The HQ's lower panels: the members, then the rival, the level, the
 * trophies, the log and the officer tools when the guild weekly system has
 * sent them. Without a member week the members are ranked by their XP.
 */
export function HqPanels({
	actions,
	hq,
	logHref,
	manageHref,
	nowMs,
	onOpenPick,
}: {
	actions?: HqActions;
	hq: GuildHq;
	/** The page with the whole guild log. */
	logHref?: string | null;
	manageHref: string;
	nowMs: number;
	onOpenPick: () => void;
}) {
	const { activity, contracts, guild, offer, rival, trophies, week } = hq;
	const { xp } = guild;
	const level = xp === undefined ? null : guildLevel(xp).level;
	const members = weekMembers(hq.members);
	const viewerId = hq.viewer?.userId;
	// Without contracts the only tool left is the header's manage button.
	const tools =
		canLead(hq.viewer?.rank) && actions && contracts && offer !== undefined
			? { actions, contracts, offer }
			: null;
	const panels: ShownPanels = {
		activity: activity !== undefined,
		level: level !== null,
		rival: rival !== undefined && week !== undefined,
		tools: tools !== null,
		trophies: trophies !== undefined && level !== null,
	};
	const place = panelPlacement(panels);
	return (
		// Phone order is the source order; the desktop grid places each.
		<div className="grid gap-4 lg:grid-cols-3">
			{rival !== undefined && week ? (
				<RivalCard
					className={place.rival}
					flag={guild}
					nowMs={nowMs}
					rival={rival}
					weekEndsAt={week.endsAt}
				/>
			) : null}
			{members ? (
				<MembersBoard
					className={place.members}
					members={members}
					nowMs={nowMs}
					viewerId={viewerId}
				/>
			) : (
				<MemberRoster
					className={place.members}
					members={hq.members}
					seats={guild.seats}
					viewerId={viewerId}
				/>
			)}
			{xp === undefined ? null : (
				<LevelCard className={place.level} flag={guild} xp={xp} />
			)}
			{trophies && level !== null ? (
				<TrophyShelf
					className={place.trophies}
					level={level}
					trophies={trophies}
				/>
			) : null}
			{activity ? (
				<ActivityLog
					activity={activity}
					className={place.activity}
					href={logHref}
					now={hq.now}
					wide={!(tools || activityBeside(panels))}
				/>
			) : null}
			{tools ? (
				<OfficerTools
					actions={tools.actions}
					className={place.tools}
					contracts={tools.contracts}
					manageHref={manageHref}
					nowMs={nowMs}
					offer={tools.offer}
					onOpenPick={onOpenPick}
				/>
			) : null}
		</div>
	);
}
