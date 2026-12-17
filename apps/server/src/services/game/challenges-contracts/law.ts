// Normalised law filters of definitions. `filter` is backfilled from the legacy
// module parameters by a one-off script (ARCHITECTURE.md §11.3); until a row is
// backfilled it is derived here from its legacy columns, so the plugin always
// receives a valid `LawFilter`. A rule that can't be read in full counts
// nothing and is logged once: read without its unknown part it would be wider
// than written and count on any map, mode or weapon (titantf/titan#776).
import {
	type LawFilter,
	LawFilterSchema,
	readLegacyLaw,
	UNREADABLE_FILTER,
} from "@hype/game-contract";

import { logGameError } from "../core/log";

export interface LawSource {
	filter?: unknown;
	gamemode?: string | null;
	map?: string | null;
	parameters?: string | null;
}

/** Rules already logged, so a snapshot per request doesn't repeat them. */
const reported = new Set<string>();
const REPORTED_MAX = 500;

function reportUnread(what: string, detail: unknown): void {
	if (reported.has(what) || reported.size >= REPORTED_MAX) {
		return;
	}
	reported.add(what);
	logGameError(`law rule can't be read, it counts nothing: ${what}`, detail);
}

export function filterOf(source: LawSource): LawFilter {
	if (source.filter !== null && source.filter !== undefined) {
		const parsed = LawFilterSchema.safeParse(source.filter);
		if (parsed.success) {
			return parsed.data;
		}
		reportUnread(`stored filter ${JSON.stringify(source.filter)}`, {
			issues: parsed.error.issues.slice(0, 3).map((i) => i.message),
		});
		return UNREADABLE_FILTER;
	}
	const read = readLegacyLaw(
		source.parameters ?? "",
		source.map ?? "",
		source.gamemode ?? ""
	);
	if (!read.ok) {
		reportUnread(
			`legacy "${source.parameters ?? ""}" map "${source.map ?? ""}" mode "${source.gamemode ?? ""}"`,
			{ unread: read.unread }
		);
	}
	return read.filter;
}
