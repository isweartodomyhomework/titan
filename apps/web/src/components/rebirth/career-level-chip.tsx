import { LevelChip } from "@/components/progression/level-badge";

import { RebirthMark } from "@/components/rebirth/rebirth-mark";

/** The career level chip with the player's rebirth mark in front of it. */
export function CareerLevelChip({
	level,
	rebirths,
}: {
	level: number;
	rebirths?: number | null;
}) {
	return (
		<span className="inline-flex shrink-0 items-center gap-1">
			<RebirthMark count={rebirths} />
			<LevelChip level={level} />
		</span>
	);
}
