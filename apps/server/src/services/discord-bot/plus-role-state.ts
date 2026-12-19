// Pure part of the Titan+ page's Discord row (titantf/titan#964): from the
// bot's last report on a member (role-sync.ts recordRoleCheck), whether the
// Titan+ role is given. No database or env here, so it tests on its own.

/**
 * given: the bot reported the member's roles right, Titan+ role among them.
 * pending: a check is due or has not been reported yet.
 * absent: the member is not in the community Discord server.
 * failed: Discord refused the change; the bot tries again within the hour.
 * off: no Titan+ role is set up, so none is given.
 */
export type PlusRoleState = "absent" | "failed" | "given" | "off" | "pending";

export interface PlusRoleRow {
	held?: number | null;
	nextAt: Date;
	outcome?: string | null;
}

/**
 * The Titan+ role of a linked member, or null when none is due (no active
 * Titan+). A row that is due again (nextAt passed) is pending: something
 * changed since the last report, e.g. Titan+ just started.
 */
export function plusRoleState({
	now,
	plusActive,
	plusRule,
	row,
}: {
	now: Date;
	plusActive: boolean;
	plusRule: boolean;
	row: PlusRoleRow | null;
}): PlusRoleState | null {
	if (!plusActive) {
		return null;
	}
	if (!plusRule) {
		return "off";
	}
	if (!row?.outcome || row.nextAt.getTime() <= now.getTime()) {
		return "pending";
	}
	if (row.outcome === "absent" || row.outcome === "failed") {
		return row.outcome;
	}
	return row.outcome === "ok" && (row.held ?? 0) > 0 ? "given" : "pending";
}
