// /guild: a guild's public summary by its tag, the same as its page on the
// website: members, XP, last week's guild contracts and the top members.
import type { GuildView } from "../backend-world";
import type { PanelBlock } from "../cards/panel";
import type { Command, CommandContext } from "../context";
import { escapeText, notice, option } from "../interaction";
import { cleanText, num } from "../text";
import { panelReply } from "./panel-reply";

type Found = Extract<GuildView, { status: "ok" }>;

const TAG_MAX = 8;
const ABOUT_MAX = 90;
const hours = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

const RANKS: Record<string, string> = {
	member: "Member",
	officer: "Officer",
	owner: "Owner",
};

function lastWeek(week: Found["lastWeek"]): string {
	if (!week) {
		return "No score";
	}
	return week.place === null
		? `${num(week.score)} points`
		: `#${num(week.place)} of ${num(week.of)}`;
}

function blocksOf({ guild, lastWeek: week, top }: Found): PanelBlock[] {
	const about = cleanText(guild.description, ABOUT_MAX);
	const blocks: PanelBlock[] = [
		{
			figure: {
				label: "Place",
				value: guild.position === null ? "None" : `#${num(guild.position)}`,
			},
			lines: [
				`[${guild.tag}]${guild.owner ? ` · Owner ${guild.owner}` : ""}`,
				...(about ? [about] : []),
			],
			name: guild.name,
			picture: null,
			type: "hero",
		},
		{
			items: [
				{
					label: "Members",
					value: `${num(guild.memberCount)} / ${num(guild.memberCap)}`,
				},
				{ label: "XP", value: num(guild.score) },
				{ label: "Playtime", value: `${hours.format(guild.playtimeHours)} h` },
				{ label: "Last week", value: lastWeek(week) },
			],
			type: "tiles",
		},
	];
	if (top.length) {
		blocks.push({
			head: "Top members",
			rows: top.map((m, n) => ({
				note: `${RANKS[m.rank] ?? "Member"} · Level ${num(m.level)}`,
				rank: n + 1,
				text: m.name,
				values: [`${num(m.xp)} XP`],
			})),
			type: "rows",
		});
	}
	return blocks;
}

export const guildCommand =
	(ctx: CommandContext): Command =>
	async (i) => {
		const raw = option(i, "tag");
		const tag = typeof raw === "string" ? raw.trim().slice(0, TAG_MAX) : "";
		if (!tag) {
			return notice("Tell me which guild: give its tag, like TTN.");
		}
		const found = await ctx.backend.guild(tag);
		if (found.status === "off") {
			return notice("Guilds are not open on the website yet.");
		}
		if (found.status !== "ok") {
			return notice(
				`No guild has the tag "${escapeText(tag)}". The guild list is on the website.`
			);
		}
		const path = `/guilds/${encodeURIComponent(found.guild.tag)}`;
		return panelReply(ctx, {
			blocks: blocksOf(found),
			buttons: [["Guild page", path]],
			name: "guild",
			right: `[${found.guild.tag}]`,
			title: "Guild",
		});
	};
