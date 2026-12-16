import { Button } from "@hype/ui/components/button";
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { ExternalLinkIcon, LogInIcon, RefreshCwIcon } from "lucide-react";

import { formatNumber, timeAgo } from "../lib/format";
import { latestNotes } from "../lib/home";
import { RELEASE_NOTES } from "../lib/home-assets";
import { keys, useAccount, useAppInfo } from "../lib/queries";
import { call } from "../lib/tauri";
import type { Account } from "../lib/types";
import { BalanceTiles } from "./balance-tiles";
import { AuthorAvatar } from "./chat-author";
import { HomeCard, OpenPage } from "./home-cards";
import { LevelChip } from "./level-chip";
import { useSignIn } from "./sign-in-prompt";

/** How many notifications the card lists. */
const SHOWN = 3;

function SignedOut() {
	const signIn = useSignIn();
	if (signIn.waiting) {
		return (
			<>
				<p className="text-sm leading-snug">
					Sign in on titan.tf. This window picks it up when you're done.
				</p>
				<div className="flex flex-wrap gap-2">
					<Button
						className="rounded-full"
						disabled={signIn.pending}
						onClick={signIn.reopen}
						variant="secondary"
					>
						<ExternalLinkIcon data-icon="inline-start" />
						Open browser again
					</Button>
					<Button
						className="rounded-full"
						onClick={signIn.cancel}
						variant="ghost"
					>
						Cancel
					</Button>
				</div>
			</>
		);
	}
	return (
		<>
			<p className="text-sm leading-snug">
				Optional. Sign in to chat with players on every Titan server, get your
				titan.tf notifications and see your level, credits, gems and lucky
				coins.
			</p>
			<div>
				<Button
					className="rounded-full bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
					disabled={signIn.pending}
					onClick={signIn.start}
				>
					<LogInIcon data-icon="inline-start" />
					Sign in with titan
				</Button>
			</div>
		</>
	);
}

function Notifications({ unread }: { unread: number }) {
	const notifications = useQuery({
		queryFn: () => call("get_notifications"),
		queryKey: keys.notifications,
	});
	const items = [...(notifications.data ?? [])]
		.sort((a, b) => Number(a.read) - Number(b.read))
		.slice(0, SHOWN);
	return (
		<div className="space-y-2">
			<p className="font-semibold text-sm">
				{unread > 0
					? `${formatNumber(unread)} unread ${unread === 1 ? "notification" : "notifications"}`
					: "No unread notifications"}
			</p>
			{items.length > 0 ? (
				<ul className="space-y-1.5">
					{items.map((item) => (
						<li
							className="flex min-w-0 items-baseline gap-2 text-sm"
							key={item.id}
						>
							<span
								className={
									item.read ? "truncate text-muted-foreground" : "truncate"
								}
								title={item.message || item.title}
							>
								{item.title}
							</span>
							<span className="ml-auto shrink-0 text-muted-foreground text-xs">
								{timeAgo(item.createdAt)}
							</span>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}

function SignedIn({ me }: { me: Account }) {
	return (
		<>
			<div className="flex min-w-0 items-center gap-3">
				<AuthorAvatar
					author={{ avatar: me.user.image ?? "", name: me.user.name }}
					className="size-12"
				/>
				<div className="min-w-0">
					<p className="truncate font-display font-extrabold text-xl leading-tight tracking-tight">
						{me.user.name}
					</p>
					<LevelChip className="mt-1" level={me.level} long />
				</div>
			</div>
			<BalanceTiles balances={me.balances} />
			<Notifications unread={me.unreadNotifications} />
		</>
	);
}

/** Signed in: level, balances, notifications. Signed out: sign in. */
export function AccountCard({ onGo }: { onGo: (page: string) => void }) {
	const account = useAccount();
	const me = account.data;
	let body = <Skeleton className="h-32" />;
	// A failed load is not "signed out" (see the Account page).
	if (account.isError && me === undefined) {
		body = (
			<>
				<p className="text-sm">Can't reach Titan. Your session is kept.</p>
				<div>
					<Button
						className="rounded-full"
						disabled={account.isFetching}
						onClick={() => account.refetch()}
						variant="secondary"
					>
						<RefreshCwIcon data-icon="inline-start" />
						Retry
					</Button>
				</div>
			</>
		);
	} else if (me) {
		body = <SignedIn me={me} />;
	} else if (me === null) {
		body = <SignedOut />;
	}
	return (
		<HomeCard
			action={
				me ? <OpenPage label="Account" onClick={() => onGo("account")} /> : null
			}
			title="Account"
		>
			{body}
		</HomeCard>
	);
}

/** The release notes of the launcher version running. */
export function NewsCard() {
	const info = useAppInfo();
	const notes = latestNotes(RELEASE_NOTES, info.data?.version);
	if (!notes) {
		return null;
	}
	return (
		<HomeCard title="What's new">
			<p className="font-display font-extrabold text-xl leading-tight tracking-tight">
				{notes.title}
			</p>
			<ul className="list-disc space-y-1.5 pl-5 text-sm leading-snug marker:text-muted-foreground">
				{notes.items.map((item) => (
					<li key={item}>{item}</li>
				))}
			</ul>
		</HomeCard>
	);
}
