// Which support tickets are reports (player and cheater reports, bug reports,
// content reports). Shared by the report review (./report-review.ts) and the
// admin XP report hooks (services/admin-xp/hooks-site.ts).
import { CONTENT_REPORT_TYPES } from "@hype/contracts/support";

/** Ticket ref types that are reports. */
export const REPORT_REF_TYPES: readonly string[] = [
	"player",
	"bug",
	...CONTENT_REPORT_TYPES,
];

/**
 * Report categories for tickets without a ref, including the legacy bug
 * categories ("Server Bug", "Website Bug", "Item/Loot Bug", ...).
 */
const REPORT_CATEGORY = /^(Player|Bug) Report$|^Report | Bug$/;

export interface ReportKindFields {
	category?: string | null;
	ref?: { type?: string | null } | null;
}

export const isReportTicket = (t: ReportKindFields): boolean =>
	REPORT_REF_TYPES.includes(t.ref?.type ?? "") ||
	REPORT_CATEGORY.test(t.category ?? "");
