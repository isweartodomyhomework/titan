import { Button } from "@hype/ui/components/button";
import { CloudOffIcon, LogInIcon } from "lucide-react";

import { useAccount } from "../lib/queries";
import { AccountMenu } from "./account-menu";
import { NotificationsBell } from "./notifications-bell";

/**
 * Sidebar footer: who is signed in, with the bell beside them and a menu to
 * the account, their profile, settings, the theme and sign out; when signed
 * out, a way to the sign-in card on the Account page.
 */
export function SidebarAccount({
	onOpenAccount,
	onOpenSettings,
}: {
	onOpenAccount: () => void;
	onOpenSettings: () => void;
}) {
	const account = useAccount();
	const me = account.data;

	if (account.isPending) {
		return <div className="h-12" />;
	}
	// get_account is null only without a session (or on a 401). An error means
	// Titan is unreachable and the session is kept, so offering sign-in here
	// would replace a working session (same rule as the Account page).
	if (account.isError && me === undefined) {
		return (
			<Button
				className="h-12 w-full justify-start rounded-full"
				onClick={onOpenAccount}
				variant="ghost"
			>
				<CloudOffIcon data-icon="inline-start" />
				Can't reach Titan
			</Button>
		);
	}
	if (!me) {
		return (
			<Button
				className="h-12 w-full justify-start rounded-full"
				onClick={onOpenAccount}
				variant="ghost"
			>
				<LogInIcon data-icon="inline-start" />
				Sign in
			</Button>
		);
	}
	return (
		<div className="flex items-center gap-1">
			<AccountMenu
				me={me}
				onOpenAccount={onOpenAccount}
				onOpenSettings={onOpenSettings}
			/>
			<NotificationsBell unread={me.unreadNotifications} />
		</div>
	);
}
