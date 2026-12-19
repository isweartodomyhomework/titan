/**
 * The merc merchants: the Quartermaster (Supply Store), the Broker
 * (Marketplace) and the Handler (Contracts). One data file, merchants.json,
 * holds their ids, names, classes, looks and lines for the site (#976) and
 * the game's CBaseNPC merchants (#340), which read the JSON as is.
 *
 * Lines are keyed by trigger:
 * - `greeting`: the first line of the day.
 * - `onScreen.<event>`: a line about live page data. `{name}` placeholders
 *   are filled from the event's values; MERCHANT_EVENTS lists each event and
 *   the placeholders it may use.
 * - `secret`: rare lines, said now and then instead of the usual one.
 * - `interaction.click` / `.hover`: a reaction to a click or a hover (in game:
 *   +use and looking at him).
 * - `interaction.hidden` / `.hiddenUndo`: the easter egg turning on and off
 *   (his `look.egg`).
 *
 * Kept free of zod (zod-free.test.ts): the site loads it in a client chunk.
 */
import data from "./merchants.json";
import type { TfClass } from "./tf2-creations/common";

export const MERCHANT_IDS = ["quartermaster", "broker", "handler"] as const;
export type MerchantId = (typeof MERCHANT_IDS)[number];

/** The site page each merchant stands on. */
export const MERCHANT_PAGES = {
	broker: "market",
	handler: "contracts",
	quartermaster: "supply",
} as const satisfies Record<MerchantId, string>;
export type MerchantPage = (typeof MERCHANT_PAGES)[MerchantId];

/** Each merchant's on-screen events and the placeholders their lines may use. */
export const MERCHANT_EVENTS = {
	broker: {
		busy: ["sold", "forSale"],
		hot: ["item", "count"],
		listed: ["item", "price"],
		quiet: ["forSale"],
		sale: ["item", "price"],
		wanted: ["item", "count", "price"],
	},
	handler: {
		claimReady: ["count", "name"],
		deadline: ["name", "time"],
		emptyBoard: [],
		newContract: ["name", "reward"],
		overdue: ["name", "fee"],
		restock: ["time"],
		signedOut: [],
	},
	quartermaster: {
		dailyDrop: ["item"],
		deal: ["item", "price", "was", "percent"],
		delivery: ["count", "time"],
		dropLow: ["item", "left"],
		dropSoldOut: ["item"],
		empty: [],
		restock: ["time"],
	},
} as const satisfies Record<MerchantId, Record<string, readonly string[]>>;

/** The events of a merchant; of several, any event of any of them. */
export type MerchantEvent<Id extends MerchantId> = Id extends MerchantId
	? keyof (typeof MERCHANT_EVENTS)[Id] & string
	: never;

export const MERCHANT_INTERACTIONS = [
	"click",
	"hover",
	"hidden",
	"hiddenUndo",
] as const;
export type MerchantInteraction = (typeof MERCHANT_INTERACTIONS)[number];

/** Weapon slots a merchant can hold. */
export const MERCHANT_SLOTS = ["primary", "secondary", "melee"] as const;
export type MerchantSlot = (typeof MERCHANT_SLOTS)[number];

export const MERCHANT_TEAMS = ["red", "blu"] as const;
export type MerchantTeam = (typeof MERCHANT_TEAMS)[number];

/** Longest line, so a bubble stays short on a phone. */
export const MERCHANT_LINE_MAX = 160;

const CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
] as const satisfies readonly TfClass[];

export interface MerchantLook {
	/** What the easter egg changes; unset fields stay as they are. */
	egg: { held?: MerchantSlot; items?: number[]; team?: MerchantTeam };
	/** The slot of the weapon in his hands (stock unless `items` has one). */
	held: MerchantSlot;
	/** TF2 item defindexes he wears or holds. */
	items: number[];
	team: MerchantTeam;
}

export interface MerchantLines {
	greeting: string[];
	interaction: Record<MerchantInteraction, string[]>;
	onScreen: Record<string, string[]>;
	secret: string[];
}

export interface Merchant {
	class: TfClass;
	id: MerchantId;
	lines: MerchantLines;
	look: MerchantLook;
	name: string;
	page: MerchantPage;
}

export interface MerchantFile {
	merchants: Merchant[];
	version: 1;
}

const PLACEHOLDER_RE = /\{(\w+)\}/g;

/** The `{name}` placeholders in a line. */
export function placeholdersOf(line: string): string[] {
	return [...line.matchAll(PLACEHOLDER_RE)].map((match) => match[1] ?? "");
}

/** Fills a line's placeholders; one without a value is left as written. */
export function fillLine(
	line: string,
	values: Readonly<Record<string, string>>
): string {
	return line.replace(PLACEHOLDER_RE, (whole, key: string) =>
		Object.hasOwn(values, key) ? (values[key] ?? whole) : whole
	);
}

/** A random entry of a non-empty list. */
export function pickOne<T>(list: readonly T[], random = Math.random): T {
	const item = list[Math.floor(random() * list.length)] ?? list[0];
	if (item === undefined) {
		throw new Error("pickOne: empty list");
	}
	return item;
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(
	list: readonly T[],
	value: unknown
): value is T {
	return (
		typeof value === "string" && (list as readonly string[]).includes(value)
	);
}

function checkLines(
	where: string,
	value: unknown,
	allowed: readonly string[]
): string[] {
	if (!Array.isArray(value) || value.length === 0) {
		return [`${where}: needs at least one line`];
	}
	const problems: string[] = [];
	for (const [index, line] of value.entries()) {
		if (typeof line !== "string" || line.trim() === "") {
			problems.push(`${where}[${index}]: not a line`);
			continue;
		}
		if (line.length > MERCHANT_LINE_MAX) {
			problems.push(`${where}[${index}]: over ${MERCHANT_LINE_MAX} chars`);
		}
		for (const key of placeholdersOf(line)) {
			if (!allowed.includes(key)) {
				problems.push(`${where}[${index}]: unknown placeholder {${key}}`);
			}
		}
	}
	return problems;
}

function checkItems(where: string, value: unknown): string[] {
	const ok =
		Array.isArray(value) &&
		value.every((item) => Number.isInteger(item) && item >= 0);
	return ok ? [] : [`${where}: needs item defindexes`];
}

function checkLook(where: string, look: unknown): string[] {
	if (!isRecord(look)) {
		return [`${where}: missing`];
	}
	const problems = checkItems(`${where}.items`, look.items);
	if (!isOneOf(MERCHANT_SLOTS, look.held)) {
		problems.push(`${where}.held: not a weapon slot`);
	}
	if (!isOneOf(MERCHANT_TEAMS, look.team)) {
		problems.push(`${where}.team: not red or blu`);
	}
	const egg = look.egg;
	if (!isRecord(egg) || Object.keys(egg).length === 0) {
		problems.push(`${where}.egg: must change something`);
		return problems;
	}
	if (egg.held !== undefined && !isOneOf(MERCHANT_SLOTS, egg.held)) {
		problems.push(`${where}.egg.held: not a weapon slot`);
	}
	if (egg.team !== undefined && !isOneOf(MERCHANT_TEAMS, egg.team)) {
		problems.push(`${where}.egg.team: not red or blu`);
	}
	if (egg.items !== undefined) {
		problems.push(...checkItems(`${where}.egg.items`, egg.items));
	}
	return problems;
}

function checkMerchantLines(
	where: string,
	id: MerchantId,
	lines: unknown
): string[] {
	if (!isRecord(lines)) {
		return [`${where}: missing`];
	}
	const problems = [
		...checkLines(`${where}.greeting`, lines.greeting, []),
		...checkLines(`${where}.secret`, lines.secret, []),
	];
	const interaction = isRecord(lines.interaction) ? lines.interaction : {};
	for (const key of MERCHANT_INTERACTIONS) {
		problems.push(
			...checkLines(`${where}.interaction.${key}`, interaction[key], [])
		);
	}
	const onScreen = isRecord(lines.onScreen) ? lines.onScreen : {};
	const events: Record<string, readonly string[]> = MERCHANT_EVENTS[id];
	for (const [event, allowed] of Object.entries(events)) {
		problems.push(
			...checkLines(`${where}.onScreen.${event}`, onScreen[event], allowed)
		);
	}
	for (const event of Object.keys(onScreen)) {
		if (!Object.hasOwn(events, event)) {
			problems.push(`${where}.onScreen.${event}: unknown event`);
		}
	}
	return problems;
}

function checkMerchant(merchant: unknown, index: number): string[] {
	const where = `merchants[${index}]`;
	if (!isRecord(merchant)) {
		return [`${where}: not an object`];
	}
	if (!isOneOf(MERCHANT_IDS, merchant.id)) {
		return [`${where}.id: unknown merchant`];
	}
	const id = merchant.id;
	const problems = [
		...checkLook(`${id}.look`, merchant.look),
		...checkMerchantLines(`${id}.lines`, id, merchant.lines),
	];
	if (!isOneOf(CLASSES, merchant.class)) {
		problems.push(`${id}.class: not a TF2 class`);
	}
	if (merchant.page !== MERCHANT_PAGES[id]) {
		problems.push(`${id}.page: should be ${MERCHANT_PAGES[id]}`);
	}
	if (typeof merchant.name !== "string" || merchant.name.trim() === "") {
		problems.push(`${id}.name: missing`);
	}
	return problems;
}

/** Everything wrong with a merchants file (empty when it is valid). */
export function checkMerchants(input: unknown): string[] {
	if (!(isRecord(input) && Array.isArray(input.merchants))) {
		return ["merchants: missing"];
	}
	const problems = input.version === 1 ? [] : ["version: should be 1"];
	problems.push(...input.merchants.flatMap(checkMerchant));
	const ids = input.merchants.map((merchant: unknown) =>
		isRecord(merchant) ? merchant.id : undefined
	);
	for (const id of MERCHANT_IDS) {
		const count = ids.filter((candidate) => candidate === id).length;
		if (count !== 1) {
			problems.push(`${id}: listed ${count} times`);
		}
	}
	return problems;
}

/** The merchants file, checked; throws on a broken one. */
export function parseMerchants(input: unknown): MerchantFile {
	const problems = checkMerchants(input);
	if (problems.length > 0) {
		throw new Error(`merchants.json: ${problems.join("; ")}`);
	}
	return input as MerchantFile;
}

export const MERCHANTS: readonly Merchant[] = parseMerchants(data).merchants;

export function merchantById(id: MerchantId): Merchant {
	const merchant = MERCHANTS.find((candidate) => candidate.id === id);
	if (!merchant) {
		throw new Error(`no merchant ${id}`);
	}
	return merchant;
}
