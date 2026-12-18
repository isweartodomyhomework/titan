"use client";

import {
	Dialog,
	DialogContent,
	DialogTrigger,
} from "@hype/ui/components/dialog";
import { cn } from "@hype/ui/lib/utils";
import { useState } from "react";

import { RingingBell, useRises } from "@/components/core/micro/ringing-bell";

import { bellLabel } from "./bell-label";
import { NotificationsPanel } from "./notifications-panel-lazy";

/** The bell: it rings and its dot pops when a notification arrives. */
function AlertsGlyph({ active, unread }: { active: boolean; unread: number }) {
	const rises = useRises(unread);
	return (
		<span className="relative">
			<RingingBell
				className={cn(
					"size-6",
					active ? "text-foreground" : "text-foreground/75"
				)}
				strokeWidth={active ? 2.4 : 1.8}
				unread={unread}
			/>
			{unread > 0 ? (
				<span
					aria-hidden="true"
					className={cn(
						"badge-pop absolute -top-1 -right-1.5 size-2.5 rounded-full bg-brand ring-2",
						active ? "ring-background" : "ring-muted"
					)}
					data-pop={rises > 0 ? "" : undefined}
					key={rises}
				/>
			) : null}
		</span>
	);
}

/**
 * The phone bar's bell, right beside the avatar that opens the menu and the
 * account (#742): it opens the latest notifications as a drawer from the
 * bottom (the dialogs' drawer, half the screen high, the list scrolling
 * inside), with a link to the full page. Loaded with next/dynamic from the
 * bar, only for a signed-in viewer.
 */
export function PhoneBell({
	active,
	item,
	pill,
	unread,
}: {
	/** The notifications page is open. */
	active: boolean;
	/** The bar's slot and pill classes (bottom-tabs.tsx). */
	item: string;
	pill: string;
	unread: number;
}) {
	const [open, setOpen] = useState(false);
	const lit = open || active;
	return (
		<Dialog onOpenChange={setOpen} open={open}>
			<DialogTrigger
				render={
					<button
						aria-label={bellLabel(unread)}
						className={item}
						type="button"
					/>
				}
			>
				<span className={cn(pill, lit && "bg-background")}>
					<AlertsGlyph active={lit} unread={unread} />
				</span>
			</DialogTrigger>
			<DialogContent className="gap-0 p-0" showCloseButton={false}>
				<NotificationsPanel
					inDialog
					onNavigate={() => setOpen(false)}
					unread={unread}
				/>
			</DialogContent>
		</Dialog>
	);
}
