import { Avatar, AvatarImage } from "@hype/ui/components/avatar";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import { ClassAvatarFallback } from "@/components/core/class-avatar";
import type { UserHit } from "@/components/core/types";
import { PlayerAvatar } from "@/components/flair/player-avatar";
import { PlayerName } from "@/components/flair/player-name";
import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { SantaHat } from "@/components/seasonal/santa-hat";
import { PlayerLink } from "@/components/social/profile-hover";
import { AvatarFire } from "@/components/streaks/avatar-fire";
import { smallAvatar } from "@/lib/avatar";

export const profileHref = (steamId: string) => `/u/${steamId}` as Route;

export function UserAvatar({
	user,
	className,
}: {
	user: Pick<UserHit, "avatar" | "name"> &
		Partial<Pick<UserHit, "flair" | "steamId">>;
	className?: string;
}) {
	return (
		<PlayerAvatar flair={user.flair} steamId={user.steamId}>
			<Avatar className={cn("size-7", className)}>
				<AvatarImage alt="" src={smallAvatar(user.avatar)} />
				<ClassAvatarFallback seed={user.name} />
				<SantaHat />
				<AvatarFire steamId={user.steamId} />
			</Avatar>
		</PlayerAvatar>
	);
}

/** Avatar + name (+ level) linking to the profile. Name colours only apply to valid hex values. */
export function UserChip({
	user,
	showLevel = false,
	className,
}: {
	user: UserHit;
	showLevel?: boolean;
	className?: string;
}) {
	return (
		<PlayerLink
			className={cn(
				"inline-flex min-w-0 items-center gap-2 hover:underline",
				className
			)}
			steamId={user.steamId}
		>
			<UserAvatar user={user} />
			<PlayerName
				birthday={user.birthday}
				className="truncate font-medium text-sm"
				flair={user.flair}
				nameColor={user.nameColor}
				steamId={user.steamId}
				tags={user.tags}
			>
				{user.name || user.steamId}
			</PlayerName>
			{showLevel ? (
				<CareerLevelChip level={user.level} rebirths={user.rebirths} />
			) : null}
		</PlayerLink>
	);
}
