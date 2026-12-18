"use client";

// Profile hover cards (like X): hover a player's avatar or name, focus it with
// the keyboard, or long-press it on a phone, and their card opens. One card
// is mounted for the whole site (`ProfileHoverCard`, in the providers); every
// `PlayerLink` is a trigger for it and passes its SteamID as the payload.
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import {
	createHoverCardHandle,
	HoverCard,
	HoverCardContent,
	HoverCardTrigger,
} from "@hype/ui/components/hover-card";
import { cn } from "@hype/ui/lib/utils";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
	type ComponentProps,
	type MouseEvent,
	type ReactNode,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";

import { openPlayerMenu } from "./player-menu-store";

/** Hover this long before the card opens. */
const OPEN_DELAY_MS = 400;
/** Grace to move the pointer from the trigger onto the card. */
const CLOSE_DELAY_MS = 150;
/** Touch: hold this long to open the card instead of following the link. */
const LONG_PRESS_MS = 450;

const profileHoverHandle = createHoverCardHandle<string>();

// The card's content (queries, levels, follow) loads with the first card.
const ProfileHoverBody = dynamic(
	() => import("./profile-hover-body").then((m) => m.ProfileHoverBody),
	{ ssr: false }
);

/** Phones (the site's mobile breakpoint): the card opens as a bottom sheet. */
const PHONE_QUERY = "(max-width: 767px)";

type SheetListener = (steamId: string) => void;
const sheetListeners = new Set<SheetListener>();

/** Opens the phone sheet; false when none is mounted. */
function openProfileSheet(steamId: string): boolean {
	for (const listener of sheetListeners) {
		listener(steamId);
	}
	return sheetListeners.size > 0;
}

/**
 * The card on a phone (#808): a bottom sheet of at most half the screen whose
 * content scrolls inside. It closes when a link in it opens another page.
 */
function ProfileSheet() {
	const [open, setOpen] = useState(false);
	const [steamId, setSteamId] = useState<string | null>(null);
	const pathname = usePathname();
	useEffect(() => {
		const listener: SheetListener = (id) => {
			setSteamId(id);
			setOpen(true);
		};
		sheetListeners.add(listener);
		return () => {
			sheetListeners.delete(listener);
		};
	}, []);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new page closes the sheet.
	useEffect(() => {
		setOpen(false);
	}, [pathname]);
	return (
		<BottomSheet onOpenChange={setOpen} open={open} title="Profile">
			<SheetBody className="px-4 pb-4">
				{steamId ? <ProfileHoverBody steamId={steamId} /> : null}
			</SheetBody>
		</BottomSheet>
	);
}

/** The one shared card. Mount once, inside the query client. */
export function ProfileHoverCard() {
	return (
		<>
			<HoverCard handle={profileHoverHandle}>
				{({ payload }) => (
					<HoverCardContent
						align="start"
						className="w-72 rounded-2xl p-4 shadow-lg"
						sideOffset={8}
					>
						{payload ? <ProfileHoverBody steamId={payload} /> : null}
					</HoverCardContent>
				)}
			</HoverCard>
			<ProfileSheet />
		</>
	);
}

/**
 * Long-press on touch opens the card; the tap that ends it does not navigate.
 * A right-click opens the player menu (Shift keeps the browser's own menu).
 */
function usePlayerPress(triggerId: string, steamId: string, href: string) {
	const timer = useRef<number | null>(null);
	const opened = useRef<boolean>(false);
	const cancel = () => {
		if (timer.current !== null) {
			window.clearTimeout(timer.current);
			timer.current = null;
		}
	};
	return {
		onClick: (event: MouseEvent) => {
			if (opened.current) {
				opened.current = false;
				event.preventDefault();
			}
		},
		onContextMenu: (event: MouseEvent) => {
			if (opened.current || timer.current !== null) {
				event.preventDefault();
				return;
			}
			if (event.shiftKey || event.defaultPrevented) {
				return;
			}
			const at = { href, steamId, x: event.clientX, y: event.clientY };
			if (openPlayerMenu(at)) {
				event.preventDefault();
				profileHoverHandle.close();
			}
		},
		onTouchCancel: cancel,
		onTouchEnd: cancel,
		onTouchMove: cancel,
		onTouchStart: () => {
			opened.current = false;
			cancel();
			timer.current = window.setTimeout(() => {
				timer.current = null;
				opened.current = true;
				const phone = window.matchMedia(PHONE_QUERY).matches;
				if (!(phone && openProfileSheet(steamId))) {
					profileHoverHandle.open(triggerId);
				}
			}, LONG_PRESS_MS);
		},
	};
}

type PlayerLinkProps = Omit<ComponentProps<typeof Link>, "href"> & {
	children: ReactNode;
	/** Defaults to the player's profile. */
	href?: Route;
	steamId: string;
};

/**
 * A link to a player (avatar, name or both) that opens their profile card on
 * hover, keyboard focus or long-press, and the player menu (player-menu.tsx)
 * on a right-click. Use it wherever a player links to
 * their profile, but not inside another card's link or the item hover card.
 */
export function PlayerLink({
	children,
	className,
	href,
	prefetch = false,
	steamId,
	...props
}: PlayerLinkProps) {
	const id = useId();
	const to = (href as string | undefined) ?? `/u/${steamId}`;
	const press = usePlayerPress(id, steamId, to);
	return (
		<HoverCardTrigger
			closeDelay={CLOSE_DELAY_MS}
			delay={OPEN_DELAY_MS}
			handle={profileHoverHandle}
			id={id}
			payload={steamId}
			render={
				<Link
					{...props}
					className={cn(
						"pointer-coarse:select-none [-webkit-touch-callout:none]",
						className
					)}
					href={to as Route}
					prefetch={prefetch}
				/>
			}
			{...press}
		>
			{children}
		</HoverCardTrigger>
	);
}
