"use client";

import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { cn } from "@hype/ui/lib/utils";
import dynamic from "next/dynamic";
import { type ReactNode, useState } from "react";
import {
	SpinningCreditsIcon,
	SpinningGemsIcon,
	SpinningLuckyCoinsIcon,
} from "@/components/core/currency-icon";
import {
	formatCredits,
	formatCreditsFull,
	formatNumber,
	formatNumberFull,
} from "@/lib/format";
import type { Balances as BalancesType } from "@/lib/types";

/**
 * Every balance follows the site-wide rule (`@hype/contracts/number-format`):
 * exact below 10,000 ("9,999", "$4,031.70"), short from there ("130.3K",
 * "$976.4K", "4.2M"), so the chip and the tiles never grow past nine
 * characters. The exact figure is in the tooltip/title and the screen-reader
 * label.
 */
const ITEMS: {
	key: keyof BalancesType;
	label: string;
	icon: (props: {
		className?: string;
		"aria-hidden"?: boolean | "true" | "false";
	}) => ReactNode;
	format: (n: number) => string;
	full: (n: number) => string;
}[] = [
	{
		format: formatCredits,
		full: formatCreditsFull,
		icon: SpinningCreditsIcon,
		key: "credits",
		label: "Credits",
	},
	{
		format: formatNumber,
		full: formatNumberFull,
		icon: SpinningGemsIcon,
		key: "gems",
		label: "Gems",
	},
	{
		format: formatNumber,
		full: formatNumberFull,
		icon: SpinningLuckyCoinsIcon,
		key: "luckycoins",
		label: "Lucky coins",
	},
];

// The wallet's cards load when the chip is first opened, never with the page.
const CurrencyWallet = dynamic(
	() =>
		import("@/components/commerce/wallet/currency-wallet").then(
			(m) => m.CurrencyWallet
		),
	{ loading: () => <div aria-hidden="true" className="aspect-[100/92]" /> }
);

/**
 * The balance chip (open rail, phone drawer, admin top bar): credits, gems
 * and lucky coins in short figures. Pressing it opens the leather wallet
 * (#968) in a popover, with all four currencies as pull-out cards. Its name
 * and title carry every exact figure ("Credits: $976,402.10, …"), so
 * keyboard, touch and screen-reader users get what the figures stand for.
 * The account menu and the phone account sheet show `BalanceTiles` instead.
 */
export function Balances({
	align = "end",
	balances,
	className,
	onNavigate,
	side = "bottom",
}: {
	align?: "center" | "end" | "start";
	balances: BalancesType;
	/** Replaces the default visibility ("hidden sm:flex") and width. */
	className?: string;
	/** Called when a link in the wallet is followed (the drawer closes). */
	onNavigate?: () => void;
	side?: "bottom" | "right" | "top";
}) {
	const [open, setOpen] = useState(false);
	const full = ITEMS.map(
		(item) => `${item.label}: ${item.full(balances[item.key])}`
	).join(", ");
	return (
		<Popover onOpenChange={setOpen} open={open}>
			<PopoverTrigger
				aria-label={`Open wallet. ${full}`}
				className={cn(
					"h-8 items-center rounded-full bg-muted px-1 font-mono font-semibold text-xs tabular-nums outline-none hover:bg-foreground/[0.07] focus-visible:ring-2 focus-visible:ring-ring aria-expanded:bg-foreground/[0.07]",
					className ?? "hidden sm:flex"
				)}
				data-testid="balances"
				title={full}
			>
				{ITEMS.map((item) => (
					<span
						aria-hidden="true"
						className="flex min-w-0 items-center justify-center gap-1.5 px-1.5"
						key={item.key}
					>
						<item.icon aria-hidden="true" className="size-3.5 shrink-0" />
						<span className="truncate">{item.format(balances[item.key])}</span>
					</span>
				))}
			</PopoverTrigger>
			<PopoverContent
				align={align}
				aria-label="Wallet"
				className="max-h-(--available-height) w-[min(26rem,calc(100vw-1.5rem))] overflow-y-auto p-3"
				collisionPadding={12}
				side={side}
				sideOffset={8}
			>
				{open ? (
					<CurrencyWallet
						onNavigate={() => {
							setOpen(false);
							onNavigate?.();
						}}
					/>
				) : null}
			</PopoverContent>
		</Popover>
	);
}

/**
 * The wallet as three equal tiles for the head of the account menu and the
 * account sheet: art and name on top, the amount below at the tile's full
 * width, so a compact figure always fits whole. Screen readers get the name
 * with the exact figure; the tile's title shows it on hover.
 */
export function BalanceTiles({
	balances,
	className,
}: {
	balances: BalancesType;
	className?: string;
}) {
	return (
		<ul
			aria-label="Balances"
			className={cn("grid grid-cols-3 gap-1", className)}
			data-testid="balance-tiles"
		>
			{ITEMS.map((item) => {
				const full = `${item.label}: ${item.full(balances[item.key])}`;
				return (
					<li
						className="flex min-w-0 flex-col gap-1 rounded-lg bg-background/70 px-2 py-1.5 dark:bg-background/45"
						key={item.key}
						title={full}
					>
						<span
							aria-hidden="true"
							className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground leading-4"
						>
							<item.icon aria-hidden="true" className="size-4 shrink-0" />
							<span className="truncate">{item.label}</span>
						</span>
						<span className="sr-only">{full}</span>
						<span
							aria-hidden="true"
							className="whitespace-nowrap font-mono font-semibold text-foreground text-sm tabular-nums leading-5"
						>
							{item.format(balances[item.key])}
						</span>
					</li>
				);
			})}
		</ul>
	);
}
