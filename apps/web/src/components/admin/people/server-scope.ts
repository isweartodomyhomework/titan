/**
 * Where a staff grant or a ban applies on the game servers (`servers`,
 * docs/game/STAFF-SYNC.md): `["*"]` (or nothing) for every server, else
 * GameServer ids and modes (`tag:<tag>`). Words for the admin pages.
 */
import type { StaffServerChoices } from "@hype/contracts/admin";

export const ALL_SERVERS = "*";
export const SERVER_CHOICES_KEY = ["admin", "staff", "servers"] as const;
const TAG_PREFIX = "tag:";

/** True for every server: no scope, an empty one, or one holding "*". */
export const isAllServers = (servers: readonly string[] | null | undefined) =>
	!servers || servers.length === 0 || servers.includes(ALL_SERVERS);

/** Why a chosen scope cannot be saved, or null. */
export function scopeProblem(
	all: boolean,
	picked: readonly string[]
): string | null {
	return all || picked.length > 0
		? null
		: "Choose at least one server or mode, or All servers.";
}

/** The value to send: ["*"] for every server, else the picked entries. */
export const scopeValue = (all: boolean, picked: readonly string[]) =>
	all ? [ALL_SERVERS] : [...picked].sort();

function joinWords(words: string[]): string {
	if (words.length <= 1) {
		return words[0] ?? "";
	}
	return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/**
 * "All servers", "Server #12", "Servers #12, #14 and mode mvm". Without the
 * choices loaded (or for a server since removed) a server reads as its count.
 */
export function scopeText(
	servers: readonly string[] | null | undefined,
	choices?: StaffServerChoices | null
): string {
	if (isAllServers(servers)) {
		return "All servers";
	}
	const list = servers ?? [];
	const modes = list
		.filter((s) => s.startsWith(TAG_PREFIX))
		.map((s) => s.slice(TAG_PREFIX.length));
	const ids = list.filter((s) => !s.startsWith(TAG_PREFIX));
	const labels = new Map(choices?.servers.map((s) => [s.id, s.label]) ?? []);
	const known = ids.flatMap((id) => {
		const label = labels.get(id);
		return label ? [`#${label}`] : [];
	});
	const unknown = ids.length - known.length;
	const parts: string[] = [];
	if (known.length > 0) {
		parts.push(
			`${known.length === 1 ? "server" : "servers"} ${known.join(", ")}`
		);
	}
	if (unknown > 0) {
		parts.push(
			known.length > 0
				? `${unknown} more`
				: `${unknown} ${unknown === 1 ? "server" : "servers"}`
		);
	}
	if (modes.length > 0) {
		parts.push(`${modes.length === 1 ? "mode" : "modes"} ${modes.join(", ")}`);
	}
	const text = joinWords(parts);
	return text.charAt(0).toUpperCase() + text.slice(1);
}
