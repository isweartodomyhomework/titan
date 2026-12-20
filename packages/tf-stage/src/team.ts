// TF2's two teams, RED and BLU: which skin a merc and his items wear, and
// the colours the editor marks a merc with.

import { TF_TEAMS, type TfTeam } from "@hype/tf-equipped";

export const TEAM_IDS = TF_TEAMS;

export type TeamId = TfTeam;

/** Each team's colour as TF2's HUD paints it, "#rrggbb". */
export const TEAM_COLORS: Readonly<Record<TeamId, string>> = {
	blu: "#5885a2",
	red: "#b8383b",
};

export function isTeamId(value: string): value is TeamId {
	return (TEAM_IDS as readonly string[]).includes(value);
}

/**
 * TF2's team paints: the BLU colour of each, by its RED one. An item keeps a
 * team paint as its RED colour (attribute 142, the BLU one in 261), and a
 * BLU merc wears the BLU side.
 */
const TEAM_PAINT_BLU: ReadonlyMap<number, number> = new Map([
	[0xb8_38_3b, 0x58_85_a2], // Team Spirit
	[0x80_30_20, 0x25_6d_8d], // The Value of Teamwork
	[0xc3_6c_2d, 0xb8_80_35], // Cream Spirit
	[0x65_47_40, 0x28_39_4d], // An Air of Debonair
	[0x3b_1f_23, 0x18_23_3d], // Balaclavas Are Forever
	[0x48_38_38, 0x38_42_48], // Operator's Overalls
	[0xa8_9a_8c, 0x83_9f_a3], // Waterlogged Lab Coat
]);

/** The colour a paint leaves on `team`'s merc: a team paint's BLU side on
 * BLU; anything else (a plain paint, a colour already BLU) as it is. */
export function paintForTeam(paint: number, team: TeamId): number {
	return team === "blu" ? (TEAM_PAINT_BLU.get(paint) ?? paint) : paint;
}
