// What a save of a server config changed, in words: the version list of the
// editor and the staff log show the same sentence.
import type {
	ConfigContent,
	ConfigPart,
} from "@hype/contracts/staff-server-configs";

const SHOWN = 5;

function list(items: readonly string[]): string {
	const rest = items.length - SHOWN;
	const shown = items.slice(0, SHOWN).join(", ");
	return rest > 0 ? `${shown} and ${rest} more` : shown;
}

/** Lower-case name to the words a change shows. */
const byName = <T extends { name: string }>(
	items: readonly T[],
	words: (item: T) => string
) => new Map(items.map((item) => [item.name.toLowerCase(), words(item)]));

function changes(
	before: Map<string, string>,
	after: Map<string, string>,
	gone: string
): string[] {
	const set = [...after].filter(([key, words]) => before.get(key) !== words);
	const lost = [...before.keys()].filter((key) => !after.has(key));
	return [
		...set.map(([, words]) => words),
		...lost.map((key) => `${gone} ${key}`),
	];
}

const partChanges = (before: ConfigPart, after: ConfigPart): string[] => [
	...changes(
		byName(before.plugins, (p) => `${p.name} ${p.on ? "on" : "off"}`),
		byName(after.plugins, (p) => `${p.name} ${p.on ? "on" : "off"}`),
		"removed plugin"
	),
	...changes(
		byName(before.settings, (s) => `${s.name} "${s.value}"`),
		byName(after.settings, (s) => `${s.name} "${s.value}"`),
		"removed setting"
	),
];

/** "only on" and "only off" of two lists of names, ignoring case. */
function difference(before: readonly string[], after: readonly string[]) {
	const old = new Set(before.map((name) => name.toLowerCase()));
	const now = new Set(after.map((name) => name.toLowerCase()));
	return {
		added: after.filter((name) => !old.has(name.toLowerCase())),
		removed: before.filter((name) => !now.has(name.toLowerCase())),
	};
}

const EMPTY: ConfigPart = { plugins: [], settings: [] };

function mapChanges(before: ConfigContent, after: ConfigContent): string[] {
	const old = new Map(before.maps.map((m) => [m.map.toLowerCase(), m]));
	const { removed } = difference(
		before.maps.map((m) => m.map),
		after.maps.map((m) => m.map)
	);
	return [
		...after.maps.flatMap((entry) => {
			const was = old.get(entry.map.toLowerCase());
			const inside = partChanges(was ?? EMPTY, entry);
			if (inside.length > 0) {
				return [`on ${entry.map}: ${list(inside)}`];
			}
			return was ? [] : [`added ${entry.map}`];
		}),
		...removed.map((map) => `removed the settings of ${map}`),
	];
}

/** Empty when the two versions hold the same. */
export function describeConfigChange(
	before: ConfigContent,
	after: ConfigContent
): string {
	const matches = difference(before.matches, after.matches);
	const values = partChanges(before, after);
	const maps = mapChanges(before, after);
	return [
		before.name === after.name ? "" : `renamed to "${after.name}"`,
		before.description === after.description ? "" : "changed the description",
		matches.added.length > 0 ? `now for ${list(matches.added)}` : "",
		matches.removed.length > 0 ? `no longer for ${list(matches.removed)}` : "",
		values.length > 0 ? list(values) : "",
		maps.length > 0 ? list(maps) : "",
	]
		.filter(Boolean)
		.join("; ");
}
