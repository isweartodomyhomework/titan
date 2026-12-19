"use client";

import type { AdminUserRow } from "@hype/contracts/admin";

import { RolePill } from "@/components/admin/kit/status-pill";
import { PickerShell } from "@/components/admin/pickers/picker-shell";
import { PlayerSearch } from "@/components/admin/pickers/player-search";

/** Step one of "Add member": find the player (the shared staff player search). */
export function PlayerPicker({
	open,
	onOpenChange,
	onPick,
	viewerId,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onPick: (user: AdminUserRow) => void;
	viewerId: string;
}) {
	return (
		<PickerShell
			description="Find the player first. You choose the role in the next step."
			onOpenChange={onOpenChange}
			open={open}
			title="Add a team member"
		>
			<PlayerSearch
				blockedReason={(u) =>
					u.id === viewerId
						? "This is you. You cannot change your own role."
						: null
				}
				onPick={onPick}
				trailing={(u) => <RolePill role={u.role} />}
			/>
		</PickerShell>
	);
}
