import { cn } from "@hype/ui/lib/utils";
import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { PlayerLink } from "@/components/social/profile-hover";
import type { PublicProfile } from "./types";

const HEX_COLOR_RE = /^[0-9a-f]{3,8}$/i;

export const avatarUrl = (avatar: string) =>
	avatar.startsWith("https://") ? avatar : undefined;

/** Avatar, with `showName` also name and level, of a user (links to the public profile). */
export function HostAvatar({
	profile,
	size = "sm",
	showName = false,
	className,
}: {
	profile: PublicProfile | null;
	size?: "sm" | "default" | "lg";
	showName?: boolean;
	className?: string;
}) {
	if (!profile) {
		return (
			<span className={cn("text-muted-foreground text-xs", className)}>
				System
			</span>
		);
	}
	const color = HEX_COLOR_RE.test(profile.nameColor)
		? `#${profile.nameColor}`
		: undefined;
	return (
		<PlayerLink
			className={cn(
				"inline-flex min-w-0 items-center gap-2 hover:underline",
				className
			)}
			steamId={profile.steamId}
		>
			<PlayerPicture
				player={{ ...profile, avatar: avatarUrl(profile.avatar) }}
				size={size}
			/>
			{showName ? (
				<>
					<span className="truncate font-medium text-sm" style={{ color }}>
						{profile.name || "Unknown"}
					</span>
					<PlayerLevel steamId={profile.steamId} />
				</>
			) : null}
		</PlayerLink>
	);
}
