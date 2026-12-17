import type { Person } from "@hype/contracts/support";
import { Badge } from "@hype/ui/components/badge";
import { cn } from "@hype/ui/lib/utils";
import type { ReactNode } from "react";
import { PlayerPicture } from "@/components/player/player-picture";
import { CareerLevelChip } from "@/components/rebirth/career-level-chip";

const COLOR = /^[0-9a-f]{3,8}$/i;

export function PersonAvatar({
	person,
	className,
}: {
	person: Pick<Person, "avatar" | "name"> & Partial<Pick<Person, "steamId">>;
	className?: string;
}) {
	return <PlayerPicture className={cn("size-8", className)} player={person} />;
}

/** Avatar + name (legacy name colour) + level / staff badge. */
export function PersonChip({
	person,
	staff,
	meta,
}: {
	person: Person;
	staff?: boolean;
	meta?: ReactNode;
}) {
	const color = COLOR.test(person.nameColor)
		? `#${person.nameColor}`
		: undefined;
	return (
		<div className="flex min-w-0 items-center gap-2.5">
			<PersonAvatar person={person} />
			<div className="min-w-0 leading-tight">
				<div className="flex items-center gap-1.5">
					<span className="truncate font-medium text-sm" style={{ color }}>
						{person.name}
					</span>
					{staff ? (
						<Badge className="h-4 px-1 text-[10px]" variant="secondary">
							Staff
						</Badge>
					) : null}
				</div>
				<div className="flex items-center gap-1 text-muted-foreground text-xs">
					<CareerLevelChip level={person.level} rebirths={person.rebirths} />
					{meta ? <span>· {meta}</span> : null}
				</div>
			</div>
		</div>
	);
}
