import type { ChatAuthor, ChatBadge } from "@hype/contracts/chat";
import { cn } from "@hype/ui/lib/utils";
import { PlayerName } from "@/components/flair/player-name";
import { PlayerPicture } from "@/components/player/player-picture";
import { CareerLevelChip } from "@/components/rebirth/career-level-chip";
import { PlayerLink } from "@/components/social/profile-hover";

const BADGE_LABEL: Record<Exclude<ChatBadge, null>, string> = {
	admin: "Admin",
	mod: "Mod",
	plus: "Titan+",
	root: "Chief Admin",
};

/** Public profile URL of a player (social package route). */
export const profileHref = (steamId: string) => `/u/${steamId}`;

export function AuthorAvatar({
	author,
	size = "default",
	className,
}: {
	author: Pick<ChatAuthor, "avatar" | "name"> &
		Partial<Pick<ChatAuthor, "flair" | "steamId">>;
	size?: "default" | "sm" | "lg";
	className?: string;
}) {
	return <PlayerPicture className={className} player={author} size={size} />;
}

/** Staff / Titan+ badge (legacy precedence: Chief Admin > Admin > Mod > Titan+). */
export function RoleBadge({ badge }: { badge: ChatBadge }) {
	if (!badge) {
		return null;
	}
	return (
		<span
			className={cn(
				"inline-flex h-4 items-center rounded-sm px-1 font-medium text-[10px] uppercase tracking-wide",
				badge === "plus"
					? "bg-tint-strong text-muted-foreground"
					: "bg-foreground text-background"
			)}
		>
			{BADGE_LABEL[badge]}
		</span>
	);
}

/** The author's career level: our own badge with the number beside it. */
export function LevelPill({ author }: { author: ChatAuthor }) {
	return <CareerLevelChip level={author.level} rebirths={author.rebirths} />;
}

/** Linked player name in their site name colour. */
export function AuthorName({
	author,
	className,
}: {
	author: ChatAuthor;
	className?: string;
}) {
	return (
		<PlayerLink
			className={cn("font-medium hover:underline", className)}
			steamId={author.steamId}
		>
			<PlayerName
				birthday={author.birthday}
				flair={author.flair}
				nameColor={author.nameColor}
				steamId={author.steamId}
				tags={author.tags}
			>
				{author.name}
			</PlayerName>
		</PlayerLink>
	);
}
