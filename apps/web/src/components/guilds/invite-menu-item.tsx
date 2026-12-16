"use client";

import { DropdownMenuItem } from "@hype/ui/components/dropdown-menu";
import { FlagIcon } from "lucide-react";
import { useMe } from "@/hooks/use-me";
import { useInviteTag } from "@/hooks/use-my-guild";

import { useSendInvite } from "./use-send-invite";

/**
 * "Invite to guild" in a player's menu: only for officers and owners, and
 * not on their own name.
 */
export function InviteMenuItem({
	name,
	steamId,
}: {
	/** For the message afterwards; the right-click menu does not know it. */
	name?: string;
	steamId: string;
}) {
	const { data: me } = useMe();
	const tag = useInviteTag();
	const invite = useSendInvite(tag ?? "");
	if (!tag || me?.profile?.steamId === steamId) {
		return null;
	}
	return (
		<DropdownMenuItem
			disabled={invite.isPending}
			onClick={() => invite.mutate({ name, steamId })}
		>
			<FlagIcon /> Invite to guild
		</DropdownMenuItem>
	);
}
