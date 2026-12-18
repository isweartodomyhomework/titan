/**
 * Pure helpers for what a server plays (titantf/titan#763): its rotation
 * filtered by a search, the time on the current map, and a map's display
 * name. Bun-tested in rotation-model.test.ts.
 */
import type {
	RotationGroup,
	ServerRotation,
} from "@hype/contracts/server-rotation";

const WORKSHOP_ID = /\.ugc\d+$/i;
const MINUTE = 60_000;

/**
 * "cp_orange_transport_alpha3" → "Orange Transport Alpha3": no workshop
 * folder or id, no mode prefix, each word capitalised (the API's own
 * `prettyMapName`, for maps the API did not name).
 */
export function prettyMap(map: string): string {
	const file = (map.split("/").pop() ?? map).replace(WORKSHOP_ID, "");
	const parts = file.split("_").filter(Boolean);
	const words = parts.length > 1 ? parts.slice(1) : parts;
	const name = words
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
	return name || map;
}

/**
 * How long the current map has been on: "under a minute", "12 min",
 * "1 h", "2 h 5 min". "" without a start or with a start in the future.
 */
export function mapTimeLabel(since: string | null, now: number): string {
	if (!since) {
		return "";
	}
	const start = new Date(since).getTime();
	if (Number.isNaN(start) || start > now + MINUTE) {
		return "";
	}
	const minutes = Math.floor(Math.max(0, now - start) / MINUTE);
	if (minutes < 1) {
		return "under a minute";
	}
	if (minutes < 60) {
		return `${minutes} min`;
	}
	const hours = Math.floor(minutes / 60);
	const rest = minutes % 60;
	return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * The groups of a rotation that match a search: a group whose name matches
 * keeps all its maps, else only the maps whose file or display name match.
 * Empty groups are left out; an empty search keeps everything.
 */
export function filterRotation(
	rotation: ServerRotation,
	query: string
): RotationGroup[] {
	const q = query.trim().toLowerCase();
	if (!q) {
		return rotation.groups;
	}
	const out: RotationGroup[] = [];
	for (const group of rotation.groups) {
		if (group.name?.toLowerCase().includes(q)) {
			out.push(group);
			continue;
		}
		const maps = group.maps.filter(
			(map) =>
				map.toLowerCase().includes(q) ||
				prettyMap(map).toLowerCase().includes(q)
		);
		if (maps.length > 0) {
			out.push({ maps, name: group.name });
		}
	}
	return out;
}

/** Whether `group` holds the map on now (the group players are in). */
export const groupHas = (group: RotationGroup, map: string | null): boolean =>
	Boolean(map) && group.maps.some((name) => same(name, map ?? ""));
