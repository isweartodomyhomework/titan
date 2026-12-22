// The `raid` event tag (#383): an approved event with it, set on a Titan
// server, is a scheduled Legends raid there (services/legends/raid-schedule.ts,
// titan-legends raids.sp). Only staff set or clear it: a player's tag `raid`
// is dropped, and a player's edit keeps whatever staff set.

/** The tag in any case. */
export const RAID_TAG_RE = /^raid$/i;

export const RAID_TAG = "raid";

export const isRaidTag = (tag: string) => RAID_TAG_RE.test(tag.trim());

/**
 * The tags to store: staff's as given; a player's without `raid`, plus it
 * back when the event had it (`previous`, empty for a new event).
 */
export function raidTagPolicy(
	tags: readonly string[],
	staff: boolean,
	previous: readonly string[] = []
): string[] {
	if (staff) {
		return [...tags];
	}
	const kept = tags.filter((t) => !isRaidTag(t));
	return previous.some(isRaidTag) ? [...kept, RAID_TAG] : kept;
}
