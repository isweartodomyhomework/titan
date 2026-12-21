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
import { LevelNum } from "@/components/core/num";
import { formatNumberFull } from "@/lib/format";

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

/**
 * "Warden, admin level 7" (staff see the level) or "Warden admin rank", and
 * the XP total when the payload has it (the public profile, #1203).
 */
export function adminBadgeLabel(badge: AdminBadge): string {
	const label =
		badge.level === undefined
			? `${badge.rankName} admin rank`
			: `${badge.rankName}, admin level ${badge.level}`;
	return badge.xp === undefined
		? label
		: `${label}, ${formatNumberFull(badge.xp)} admin XP`;
}

/**
 * The admin level as a chip in the profile's levels row (#1203), laid out
 * like the career chip: symbol, "Admin", the rank's name, then "Lv" and the
 * level.
 */
function AdminLevelChip({
	badge,
	className,
}: {
	badge: AdminBadge & { level: number };
	className?: string;
}) {
	const look = RANK_LOOK[badge.rank] ?? RANK_LOOK.recruit;
	const Icon = look.icon;
	const label = adminBadgeLabel(badge);
	return (
		<span
			className={cn(
				"inline-flex min-h-6 max-w-full flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl bg-muted py-1 pr-2.5 pl-1.5 text-xs leading-4",
				className
			)}
			title={label}
		>
			<Icon
				aria-hidden="true"
				className="size-4 shrink-0"
				strokeWidth={2.25}
				style={{ color: look.color }}
			/>
			<span
				aria-hidden="true"
				className="whitespace-nowrap text-muted-foreground"
			>
				Admin
			</span>
			<span
				aria-hidden="true"
				className="whitespace-nowrap font-medium text-foreground"
			>
				{badge.rankName}
			</span>
			<span
				aria-hidden="true"
				className="whitespace-nowrap text-foreground tabular-nums"
			>
				<span className="text-muted-foreground">Lv </span>
				<span className="font-semibold">
					<LevelNum value={badge.level} />
				</span>
			</span>
			<span className="sr-only">{label}</span>
		</span>
	);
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
	variant = "pill",
}: {
	badge: AdminBadge | null | undefined;
	className?: string;
	/** "level": the chip for a row of levels (needs the level number). */
	variant?: "level" | "pill";
}) {
	if (!badge) {
		return null;
	}
	if (variant === "level" && badge.level !== undefined) {
		return (
			<AdminLevelChip
				badge={{ ...badge, level: badge.level }}
				className={className}
			/>
		);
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
