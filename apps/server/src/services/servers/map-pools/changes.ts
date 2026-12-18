// What a save of a map pool changed, in words: the version list of the editor
// and the staff log show the same sentence.
import {
	type PoolMap,
	poolEntryKey,
	poolEntryLabel,
} from "@hype/contracts/staff-map-pools";

interface PoolContent {
	description: string;
	maps: readonly PoolMap[];
	name: string;
}

const NAMES_SHOWN = 5;

function names(list: readonly string[]): string {
	const shown = list.slice(0, NAMES_SHOWN).join(", ");
	const rest = list.length - NAMES_SHOWN;
	return rest > 0 ? `${shown} and ${rest} more` : shown;
}

const maps = (list: readonly string[]) =>
	`${list.length === 1 ? "map" : `${list.length} maps:`} ${names(list)}`;

/** Pools saved before groups came have none. */
interface Entry {
	group?: string;
	map: string;
}
const keyOf = (entry: Entry) =>
	poolEntryKey({ group: entry.group ?? "", map: entry.map });
const labelOf = (entry: Entry) =>
	poolEntryLabel({ group: entry.group ?? "", map: entry.map });

const keysOf = (list: readonly PoolMap[]) => list.map(keyOf);

const offKey = (entry: PoolMap) =>
	entry.offMissions
		.map((name) => name.toLowerCase())
		.toSorted()
		.join("\n");

/** Empty when the two versions are the same. */
export function describePoolChange(
	before: PoolContent,
	after: PoolContent
): string {
	const old = new Map(before.maps.map((m) => [keyOf(m), m]));
	const now = new Set(keysOf(after.maps));
	const added = after.maps.filter((m) => !old.has(keyOf(m)));
	const removed = before.maps.filter((m) => !now.has(keyOf(m)));
	const kept = keysOf(before.maps).filter((key) => now.has(key));
	const keptNow = keysOf(after.maps).filter((key) => old.has(key));
	const missions = after.maps.filter((m) => {
		const was = old.get(keyOf(m));
		return was ? offKey(was) !== offKey(m) : m.offMissions.length > 0;
	});
	const parts = [
		before.name === after.name ? "" : `renamed to "${after.name}"`,
		before.description === after.description ? "" : "changed the description",
		added.length > 0 ? `added ${maps(added.map(labelOf))}` : "",
		removed.length > 0 ? `removed ${maps(removed.map(labelOf))}` : "",
		kept.join("\n") === keptNow.join("\n") ? "" : "changed the order",
		missions.length > 0
			? `changed the missions of ${names(missions.map(labelOf))}`
			: "",
	];
	return parts.filter(Boolean).join("; ");
}
