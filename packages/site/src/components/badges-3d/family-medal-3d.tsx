"use client";

import { Badge3D } from "@/components/badges-3d/badge-3d";
import type { Badge3DMotion } from "@/components/badges-3d/badge-3d-kinds";
import { FamilyMedalArt } from "@/components/badges-3d/family-medal-art";
import { kitMedal } from "@/components/badges-3d/medal-kit";

/**
 * A family medal of titan#769 (contributor, donor, years, Smissmas, Secret
 * Santa, challenges, contracts) in 3D, its 2D art while the model loads or
 * where WebGL is off. `number` is the count or year it carries, if any.
 */
export function FamilyMedal3D({
	calm,
	className,
	interactive,
	medalKey,
	number,
	size = 48,
}: Badge3DMotion & {
	medalKey: string;
	number?: number | null;
	size?: number;
}) {
	// Years print as they are ("2026"), not as a level ("2,026").
	const shown =
		number === null || number === undefined || !kitMedal(medalKey)?.number
			? null
			: String(number);
	return (
		<Badge3D
			badgeKey={medalKey}
			calm={calm}
			className={className}
			fallback={
				<FamilyMedalArt medalKey={medalKey} number={shown} size={size} />
			}
			interactive={interactive}
			number={shown}
		/>
	);
}
