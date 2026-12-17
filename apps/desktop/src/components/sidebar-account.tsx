import { Button } from "@hype/ui/components/button";
import { cn } from "cn";
import { CloudOffIcon, LogInIcon, type LucideIcon } from "lucide-react";

import { useAccount } from "../lib/queries";
import { AccountMenu } from "./account-menu";
import { NotificationsBell } from "./notifications-bell";

/** A footer button: icon and words, or the icon alone in the rail (#736). */
function FooterButton({
	icon: Icon,
	label,
	onClick,
	rail,
}: {
	icon: LucideIcon;
	label: string;
	onClick: () => void;
	rail: boolean;
}) {
	return (
		<Button
			className={cn(
				"h-12 rounded-full",
				rail ? "w-12 justify-center px-0" : "w-full justify-start"
			)}
			data-tip-side={rail ? "right" : undefined}
			onClick={onClick}
			title={rail ? label : undefined}
			variant="ghost"
		>
			<Icon data-icon={rail ? undefined : "inline-start"} />
			<span className={rail ? "sr-only" : undefined}>{label}</span>
		</Button>
	);
}

/**
 * Sidebar footer: who is signed in, with the bell beside them and a menu to
 * the account, their profile, settings, the theme and sign out; when signed
 * out, a way to the sign-in card on the Account page.
 */
export function SidebarAccount({
	onOpenAccount,
	onOpenSettings,
	rail = false,
}: {
	onOpenAccount: () => void;
	onOpenSettings: () => void;
	/** Icons only, stacked (a narrow window). */
	rail?: boolean;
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
			<FooterButton
				icon={CloudOffIcon}
				label="Can't reach Titan"
				onClick={onOpenAccount}
				rail={rail}
			/>
		);
	}
	if (!me) {
		return (
			<FooterButton
				icon={LogInIcon}
				label="Sign in"
				onClick={onOpenAccount}
				rail={rail}
			/>
		);
	}
	return (
		<div className={cn("flex items-center gap-1", rail && "flex-col")}>
			<AccountMenu
				me={me}
				onOpenAccount={onOpenAccount}
				onOpenSettings={onOpenSettings}
				rail={rail}
			/>
			<NotificationsBell unread={me.unreadNotifications} />
		</div>
	);
}
