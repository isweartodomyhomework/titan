"use client";

import { BellIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";

import type { Me } from "@/lib/types";

import { Balances } from "./balances";
import { RailNotifications } from "./rail-notifications";
import { RailPlay } from "./rail-play";
import { UserMenu } from "./user-menu";

/** These labels fade in with the last rows of the menu. */
const LATE = { "--i": 6 } as CSSProperties;

/**
 * Bottom of the desktop rail for a signed-in viewer: wallet, Play, the bell
 * and the account. The bell sits right beside the account button (#742, the
 * launcher's pattern, #547): in the rail's one column that is just above it.
 * The closed rail shows Play, the bell and the avatar; the wallet sits above
 * them and only shows in the open rail, so no button moves.
 * The phone drawer shows the same block with its labels always on, without
 * the bell: the phone bar has it, beside the avatar that opens the drawer.
 * Loaded with next/dynamic from the rail (see app-sidebar.tsx).
 */
export function RailAccount({
	me,
	onNavigate,
}: {
	me: Me;
	/** The phone drawer closes itself when Play is tapped. */
	onNavigate?: () => void;
}) {
	const pathname = usePathname();
	// The drawer passes `onNavigate`; the rail does not.
	const drawer = onNavigate !== undefined;
	return (
		<div className="flex flex-col gap-2">
			<div className="rail-label w-64" data-quiet-balances="" style={LATE}>
				<Balances
					balances={me.balances}
					className="flex w-full [&>button:not(:first-child)]:shrink-0 [&>button]:flex-auto [&>button]:gap-1 [&>button]:px-2"
				/>
			</div>
			<RailPlay onNavigate={onNavigate} />
			{drawer ? null : (
				<RailNotifications
					icon={BellIcon}
					index={6}
					pathname={pathname}
					title="Notifications"
					unread={me.unreadNotifications}
				/>
			)}
			<UserMenu me={me} variant="row" />
		</div>
	);
}
