// Which preview an item gets, the one rule for every place that shows one:
// the hover card, the shop dialog, the inventory inspect window and the
// market item page. Pure (no React), so every kind is tested on its own
// (item-preview-kind.test.ts). A kind without a preview shows its normal
// picture and no Preview button.
import { itemEffectOf } from "@hype/contracts/item-effects";
import { itemTypeExplanation } from "@hype/contracts/item-schema";
import { itemKindOf } from "@hype/contracts/staff-item-kinds";

import { isSoundItemType, itemSound } from "@/lib/item-sounds";

import { effectItemOf } from "../effect-art";
import { isChatItem } from "./chat-preview";

/**
 * - `sound`: the sound player (Battle Calls, cries, reactions, REM, Dispenser
 *   Themes), with the line of when it plays.
 * - `chat`: the chat box (dyes, name tags, divider, Dead and Spectator tags,
 *   join, join team and leave messages).
 * - `effect`: the other text items in their game spot (HUD Title, Death
 *   Card, Chat Bubble).
 * - `none`: the normal picture only.
 */
export type ItemPreviewKind = "sound" | "chat" | "effect" | "none";

export interface PreviewSubject {
	function?: string | null;
	name: string;
	type?: string | null;
}

/** Kinds that never get a preview, whatever their type says. */
const NO_PREVIEW_KINDS = new Set([
	"consumable",
	"chest",
	"giftCard",
	"expPack",
]);

export function itemPreviewKind(item: PreviewSubject): ItemPreviewKind {
	const type = (item.type ?? "").trim();
	const fn = (item.function ?? "").trim();
	if (NO_PREVIEW_KINDS.has(itemKindOf(type, fn))) {
		return "none";
	}
	if (itemSound(type, fn)) {
		return "sound";
	}
	if (isChatItem({ function: fn, name: item.name, type })) {
		return "chat";
	}
	if (effectItemOf({ fn, type })) {
		return "effect";
	}
	return "none";
}

/**
 * Whether an item of this type can get a preview at all, before its function
 * is known: a place reads the function from the catalog only then. An unknown
 * type may be anything.
 */
export function typeMayPreview(type: string | null | undefined): boolean {
	const t = (type ?? "").trim();
	return (
		!t ||
		isSoundItemType(t) ||
		t === "Chat Dye" ||
		t === "Name Dye" ||
		t.includes("Name Tag") ||
		itemEffectOf(t) !== null
	);
}

/** Whether the item gets a preview (and so a Preview button). */
export const hasItemPreview = (item: PreviewSubject): boolean =>
	itemPreviewKind(item) !== "none";

/**
 * When a sound item plays in game. Each `clause` is a part of the type's own
 * explanation (ITEM_TYPE_EXPLANATIONS), so the line never says more than the
 * item type does; the test checks it.
 */
export const SOUND_WHEN: Readonly<
	Record<string, { clause: string; lead: string }>
> = {
	"Battle Call": {
		clause: "Replaces your Battle Cry voice lines",
		lead: "",
	},
	"Death Cry": { clause: "when you die in game", lead: "Plays" },
	"Dispenser Theme": {
		clause: "from every dispenser you build, until the dispenser is gone",
		lead: "Loops",
	},
	"Medic Cry": { clause: "when you call for a medic in game", lead: "Plays" },
	REM: {
		clause: "when your team wins a round",
		lead: "Can play as the round end music for everyone",
	},
	"Taunt Reaction": { clause: "when you taunt in game", lead: "Plays" },
	"Ubercharge Reaction": {
		clause: "when you deploy an ÜberCharge in game",
		lead: "Plays",
	},
};

/** "Plays when you die in game.", or null for a type without the line. */
export function soundWhen(type: string | null | undefined): string | null {
	const key = (type ?? "").trim();
	const when = Object.hasOwn(SOUND_WHEN, key) ? SOUND_WHEN[key] : undefined;
	if (!(when && itemTypeExplanation(key)?.includes(when.clause))) {
		return null;
	}
	const text = when.lead ? `${when.lead} ${when.clause}` : when.clause;
	return `${text}.`;
}
