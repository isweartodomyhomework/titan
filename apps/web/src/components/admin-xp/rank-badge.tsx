import {
	ADMIN_RANK_COLORS,
	type AdminBadge,
	type AdminRank,
} from "@hype/contracts/admin-xp";
import { cn } from "@hype/ui/lib/utils";
import {
	CrownIcon,
	GemIcon,
	type LucideIcon,
	MedalIcon,
	ShieldCheckIcon,
	ShieldIcon,
	ShieldPlusIcon,
} from "lucide-react";

/**
 * Each admin rank's symbol and colour (#1164; the rank title has the same
 * colour). The colour is only on the symbol, which keeps at least 3:1
 * contrast on the light and the dark page; the rank's name is in the theme's
 * own text colour.
 */
const RANK_LOOK: Record<AdminRank, { color: string; icon: LucideIcon }> = {
	marshal: { color: ADMIN_RANK_COLORS.marshal, icon: MedalIcon },
	overseer: { color: ADMIN_RANK_COLORS.overseer, icon: CrownIcon },
	paragon: { color: ADMIN_RANK_COLORS.paragon, icon: GemIcon },
	recruit: { color: ADMIN_RANK_COLORS.recruit, icon: ShieldIcon },
	sentinel: { color: ADMIN_RANK_COLORS.sentinel, icon: ShieldPlusIcon },
	warden: { color: ADMIN_RANK_COLORS.warden, icon: ShieldCheckIcon },
};

/** "Warden, admin level 7" (staff see the level) or "Warden admin rank". */
export function adminBadgeLabel(badge: AdminBadge): string {
	return badge.level === undefined
		? `${badge.rankName} admin rank`
		: `${badge.rankName}, admin level ${badge.level}`;
}

/** The admin badge a payload carries, if any (profiles, the team list). */
export function adminBadgeOf(data: object): AdminBadge | null {
	const badge = (data as { adminBadge?: AdminBadge | null }).adminBadge;
	return badge?.rank && badge.rank in RANK_LOOK ? badge : null;
}

/**
 * A staff member's admin rank from admin XP (#1164): the rank's symbol and
 * name, and the level number only when the payload has it (staff viewers).
 * Renders nothing without a badge (players, or staff without admin XP).
 */
export function AdminRankBadge({
	badge,
	className,
}: {
	badge: AdminBadge | null | undefined;
	className?: string;
}) {
	if (!badge) {
		return null;
	}
	const look = RANK_LOOK[badge.rank] ?? RANK_LOOK.recruit;
	const Icon = look.icon;
	const label = adminBadgeLabel(badge);
	return (
		<span
			className={cn(
				"inline-flex h-6 w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-tint px-2 font-medium text-foreground text-xs leading-none tracking-normal",
				className
			)}
			title={label}
		>
			<Icon
				aria-hidden="true"
				className="size-3.5 shrink-0"
				strokeWidth={2.25}
				style={{ color: look.color }}
			/>
			<span aria-hidden="true">{badge.rankName}</span>
			{badge.level === undefined ? null : (
				<span aria-hidden="true" className="text-muted-foreground tabular-nums">
					Lv {badge.level}
				</span>
			)}
			<span className="sr-only">{label}</span>
		</span>
	);
}
