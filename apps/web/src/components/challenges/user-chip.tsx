import { PlayerLevel } from "@/components/player/player-level";
import { PlayerPicture } from "@/components/player/player-picture";
import { PlayerLink } from "@/components/social/profile-hover";
import type { UserView } from "./types";

const HEX_COLOR = /^[0-9a-f]{6}$/i;

/** Avatar, name and level, linking to the public profile. */
export function UserChip({
	user,
	prefix,
}: {
	prefix?: string;
	user: UserView | null;
}) {
	if (!user) {
		return <span className="text-muted-foreground">Unknown player</span>;
	}
	const color = HEX_COLOR.test(user.nameColor)
		? `#${user.nameColor}`
		: undefined;
	return (
		<PlayerLink
			className="inline-flex min-w-0 items-center gap-2 hover:underline"
			steamId={user.steamId}
		>
			<PlayerPicture className="size-6" player={user} />
			{prefix ? (
				<span className="text-muted-foreground text-xs">{prefix}</span>
			) : null}
			<span className="truncate" style={color ? { color } : undefined}>
				{user.name || "Player"}
			</span>
			<PlayerLevel steamId={user.steamId} />
		</PlayerLink>
	);
}
