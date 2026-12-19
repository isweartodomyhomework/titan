// Which line a merchant says: never the same one twice in a row, a rare
// secret now and then, page news filled with the page's own values.

import {
	fillLine,
	MERCHANT_SECRET_CHANCE,
	type Merchant,
	type MerchantInteraction,
	pickOne,
} from "@hype/contracts/merchants";

import type { MerchantNews } from "./merchant-events";

/** How often a click, or the day's hello, turns into a secret. */
export const SECRET_ON_CLICK = 1 / 25;
/** The greeting's rate is the merchant's own, shared with the game (#340). */
export function secretOnGreeting(merchant: Merchant): number {
	return merchant.lines.secretChance ?? MERCHANT_SECRET_CHANCE;
}
/** How often a click gets page news instead of a click line. */
const NEWS_ON_CLICK = 0.4;

type Random = () => number;

/** A line of `list` other than `last`, when there is another. */
export function freshLine(
	list: readonly string[],
	last: string,
	random: Random = Math.random
): string {
	const others = list.filter((line) => line !== last);
	return pickOne(others.length > 0 ? others : list, random);
}

export function greetingLine(
	merchant: Merchant,
	last: string,
	random: Random = Math.random
): string {
	const { greeting, secret } = merchant.lines;
	const pool = random() < secretOnGreeting(merchant) ? secret : greeting;
	return freshLine(pool, last, random);
}

export function newsLine(
	merchant: Merchant,
	news: MerchantNews,
	last: string,
	random: Random = Math.random
): string | null {
	const lines = merchant.lines.onScreen[news.event] ?? [];
	return lines.length > 0
		? fillLine(freshLine(lines, last, random), news.values)
		: null;
}

export function interactionLine(
	merchant: Merchant,
	kind: MerchantInteraction,
	last: string,
	random: Random = Math.random
): string {
	return freshLine(merchant.lines.interaction[kind], last, random);
}

/** A click: now and then a secret, else news of the page or a click line. */
export function clickLine(
	merchant: Merchant,
	news: readonly MerchantNews[],
	last: string,
	random: Random = Math.random
): string {
	if (random() < SECRET_ON_CLICK) {
		return freshLine(merchant.lines.secret, last, random);
	}
	const story =
		news.length > 0 && random() < NEWS_ON_CLICK ? pickOne(news, random) : null;
	const told = story ? newsLine(merchant, story, last, random) : null;
	return told ?? interactionLine(merchant, "click", last, random);
}
