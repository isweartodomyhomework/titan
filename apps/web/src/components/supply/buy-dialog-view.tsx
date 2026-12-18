"use client";

import type { SupplyOffer } from "@hype/contracts/supply";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { useRef, useState } from "react";

import { RecipientPicker } from "@/components/commerce/recipient-picker";
import type { Recipient } from "@/components/commerce/types";
import { ItemImg, itemFrame } from "@/components/items/item-image";
import { fromBasic } from "@/components/items/preview/preview-from";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { useMe } from "@/hooks/use-me";
import { ApiError } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { steamSignInUrl } from "@/lib/steam-sign-in";

import {
	chargeLabel,
	hoursLabel,
	limitLine,
	orderBlock,
	percentOff,
	priceLabel,
	utcLabel,
} from "./format";
import { type BuyInput, useBuyOffer } from "./hooks";

const HOUR = 3_600_000;

/** What happens to the money and the goods, in plain words. */
function Terms({
	offer,
	recipient,
	serverNow,
	balanceAfter,
}: {
	offer: SupplyOffer;
	recipient: Recipient | null;
	serverNow: string;
	balanceAfter: number | null;
}) {
	const charge = chargeLabel(offer.currency, offer.price);
	const whose = recipient ? `${recipient.name}'s` : "your";
	const arrival = new Date(
		Date.parse(serverNow) + offer.deliveryHours * HOUR
	).toISOString();
	const off = percentOff(offer.price, offer.compareAtPrice);
	const limit = limitLine(offer);
	return (
		<ul className="space-y-2 rounded-lg bg-tint p-3 text-sm">
			<li>
				<span className="font-medium">
					You pay {charge} now
					{off !== null && offer.compareAtPrice !== null ? (
						<>
							{" "}
							instead of{" "}
							<s>{priceLabel(offer.currency, offer.compareAtPrice)}</s>, {off}%
							off
						</>
					) : null}
					.
				</span>
				{balanceAfter !== null && balanceAfter >= 0 ? (
					<span className="text-muted-foreground">
						{" "}
						{chargeLabel(offer.currency, balanceAfter)} stay in your balance.
					</span>
				) : null}
			</li>
			{offer.deliveryHours === 0 ? (
				<li>
					The goods go into {whose} inventory at once. This order cannot be
					cancelled.
				</li>
			) : (
				<>
					<li>
						The goods arrive in {whose} inventory in{" "}
						{hoursLabel(offer.deliveryHours)}: about{" "}
						<time dateTime={arrival} title={utcLabel(arrival)}>
							{formatDateTime(arrival)}
						</time>
						.
					</li>
					<li>
						Until then you can cancel under My orders and get {charge} back.
					</li>
				</>
			)}
			{recipient ? (
				<li>{recipient.name} is told that you sent it when it arrives.</li>
			) : null}
			{limit === null ? null : <li>Limit: {limit}.</li>}
		</ul>
	);
}

/** The goods in the order: picture, quantity, name, quality and type. */
function OrderLines({ offer }: { offer: SupplyOffer }) {
	return (
		<ul className="space-y-1.5">
			{offer.items.map((line) => (
				<li className="flex items-center gap-3" key={line.id}>
					<span
						className="item-frame flex size-12 shrink-0 items-center justify-center bg-tint"
						{...itemFrame(line.quality)}
					>
						<ItemImg
							alt=""
							className="p-1.5"
							iconClassName="size-5"
							image={line.image}
							preview={fromBasic(line)}
							quality={line.quality}
							size={48}
						/>
					</span>
					<span className="min-w-0">
						<span className="block truncate font-medium text-sm">
							{line.quantity} × <ColouredText text={line.name} />
						</span>
						<span className="block text-muted-foreground text-xs">
							{line.quality} {line.type}
						</span>
					</span>
				</li>
			))}
		</ul>
	);
}

/** Me or another player; for another player, the recipient picker. */
function WhoFor({
	gift,
	onGift,
	recipient,
	onRecipient,
}: {
	gift: boolean;
	onGift: (gift: boolean) => void;
	recipient: Recipient | null;
	onRecipient: (recipient: Recipient | null) => void;
}) {
	return (
		<fieldset className="space-y-2">
			<legend className="font-medium text-sm">Who is it for?</legend>
			<div className="flex gap-2">
				<Button
					aria-pressed={!gift}
					onClick={() => onGift(false)}
					size="sm"
					variant={gift ? "outline" : "default"}
				>
					Me
				</Button>
				<Button
					aria-pressed={gift}
					onClick={() => onGift(true)}
					size="sm"
					variant={gift ? "default" : "outline"}
				>
					Another player
				</Button>
			</div>
			{gift ? (
				<RecipientPicker onChange={onRecipient} value={recipient} />
			) : null}
		</fieldset>
	);
}

/**
 * Why this offer cannot be ordered now: the server's reason when it refused
 * the last try (409: sold out, limit reached, ended, a changed price), else
 * what the latest page says (sold out, ended, the limit). `stopped`: the pay
 * button stays off; only a changed price may be paid again at once.
 */
function refusalOf(
	offer: SupplyOffer,
	error: unknown,
	triedOfferId: string | undefined
): { reason: string | null; stopped: boolean } {
	const refused =
		error instanceof ApiError &&
		error.status === 409 &&
		triedOfferId === offer.id
			? error
			: null;
	const block = orderBlock(offer);
	return {
		reason: refused?.message ?? block,
		stopped:
			block !== null || (refused !== null && refused.code !== "PRICE_CHANGED"),
	};
}

/** The viewer's balance in the offer's currency; null signed out. */
function balanceOf(
	me: { balances: { credits: number; gems: number } } | null | undefined,
	currency: SupplyOffer["currency"]
): number | null {
	if (!me) {
		return null;
	}
	return currency === "gems" ? me.balances.gems : me.balances.credits;
}

/** Order a supply offer, at most one request at a time. */
function useSingleBuy(onDone: () => void) {
	const buy = useBuyOffer(onDone);
	// A second click before the first request settles sends nothing (the
	// button turns disabled a render later; the server refuses a repeat too).
	const sending = useRef<boolean>(false);
	const pay = (input: BuyInput) => {
		if (sending.current) {
			return;
		}
		sending.current = true;
		buy.mutate(input, {
			onSettled: () => {
				sending.current = false;
			},
		});
	};
	return { buy, pay };
}

export interface BuyDialogProps {
	/** Where signing in returns to. */
	callbackURL?: string;
	offer: SupplyOffer | null;
	onClose: () => void;
	/** `now` of the response that carried the offer. */
	serverNow: string;
}

/**
 * Confirmation of a supply order: what is in it, who it is for, exactly what
 * is charged and when the goods arrive. Signed-out visitors get a sign-in
 * link instead of a pay button.
 */
export function BuyDialogView({
	offer,
	serverNow,
	onClose,
	callbackURL = "/supply",
}: BuyDialogProps) {
	const { data: me } = useMe();
	const [gift, setGift] = useState(false);
	const [recipient, setRecipient] = useState<Recipient | null>(null);
	const { buy, pay } = useSingleBuy(() => close());
	function close() {
		setGift(false);
		setRecipient(null);
		buy.reset();
		onClose();
	}
	if (!offer) {
		return null;
	}
	const balance = balanceOf(me, offer.currency);
	const affordable = balance !== null && balance >= offer.price;
	const to = gift ? recipient : null;
	const charge = chargeLabel(offer.currency, offer.price);
	const refusal = refusalOf(offer, buy.error, buy.variables?.offer.id);
	let notice: string | null = refusal.reason;
	if (notice === null && me && !affordable) {
		notice = `You have ${chargeLabel(offer.currency, balance ?? 0)}. This order costs ${charge}.`;
	}
	return (
		<Dialog
			onOpenChange={(open) => {
				if (!open) {
					close();
				}
			}}
			open
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Order {offer.title}?</DialogTitle>
					<DialogDescription>
						{offer.pitch || "A supply order from Titan."}
					</DialogDescription>
				</DialogHeader>
				<OrderLines offer={offer} />
				{me ? (
					<WhoFor
						gift={gift}
						onGift={setGift}
						onRecipient={setRecipient}
						recipient={recipient}
					/>
				) : null}
				<Terms
					balanceAfter={balance === null ? null : balance - offer.price}
					offer={offer}
					recipient={to}
					serverNow={serverNow}
				/>
				{notice ? (
					<p className="font-medium text-destructive text-sm" role="alert">
						{notice}
					</p>
				) : null}
				<DialogFooter>
					<Button onClick={close} variant="outline">
						Not now
					</Button>
					{me ? (
						<Button
							disabled={
								!affordable ||
								buy.isPending ||
								refusal.stopped ||
								(gift && !recipient)
							}
							onClick={() => pay({ offer, recipient: to })}
						>
							{affordable
								? `Pay ${charge} and order`
								: `Not enough ${offer.currency}`}
						</Button>
					) : (
						<Button
							nativeButton={false}
							render={<a href={steamSignInUrl(callbackURL)} />}
						>
							Sign in to order
						</Button>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
