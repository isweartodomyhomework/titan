"use client";

/**
 * The new items window: items that reached the player outside a game moment
 * (play-time drops, gifts, birthday gifts, rebirth chests, rewards from staff
 * or the community). Titan's own dialog, buttons and type, in light and dark;
 * on a phone it is a bottom drawer, half the screen at most, scrolling inside
 * (dialog.tsx). Seeing an item here counts: the game will not announce it
 * again when the player joins.
 *
 * Identical items (same name, quality, picture, way and sender) are one tile
 * with a count, such as "Legendary Chest x29". Up to five tiles: one at a time,
 * each with a reveal (item-reveal.tsx), rarer ones last, Next between them.
 * More: one grid. Closing early only counts the items the player has seen.
 */
import { plainText } from "@hype/contracts/colour-codes";
import {
	FOUND_HEADLINES,
	FOUND_LINES,
	type FoundItem,
	type FoundMethod,
} from "@hype/contracts/found";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { ItemImg, itemFrame, QualityTag } from "@/components/items/item-image";
import { ColouredText } from "@/components/name-tags/coloured-text";
import { normalizeQuality } from "@/lib/items";
import { ItemReveal, RevealLine, revealTier } from "./item-reveal";

// The wire shape and the wording per way of getting it live in
// `@hype/contracts/found` (GET /api/inventory/found).
export type { FoundItem, FoundMethod } from "@hype/contracts/found";

const STEP_LIMIT = 5;
const GRID_LIMIT = 12;

/** Identical items, shown once with a count. */
export interface FoundGroup {
	ids: string[];
	item: FoundItem;
	key: string;
}

/** Group identical items; rarer groups come last (stable within a tier). */
export function groupFound(items: readonly FoundItem[]): FoundGroup[] {
	const groups = new Map<string, FoundGroup>();
	for (const item of items) {
		const key = JSON.stringify([
			item.name,
			item.quality,
			item.image,
			item.color ?? null,
			item.method,
			item.from ?? null,
		]);
		const group = groups.get(key);
		if (group) {
			group.ids.push(item.id);
		} else {
			groups.set(key, { ids: [item.id], item, key });
		}
	}
	return [...groups.values()].sort(
		(a, b) => revealTier(a.item.quality) - revealTier(b.item.quality)
	);
}

/** The headline of a stack, where the game's wording is about one item. */
const PLURAL_HEADLINES: Partial<Record<FoundMethod, string>> = {
	drop: "You have found new items!",
	gift: "You received gifts!",
	reward: "You earned rewards!",
	staff: "You have been given items",
};

function headline(method: FoundMethod, count: number): string {
	const plural = count > 1 ? PLURAL_HEADLINES[method] : undefined;
	return plural ?? FOUND_HEADLINES[method];
}

/** The grid's headline: what they are for when they are all rebirth chests. */
function gridHeadline(groups: readonly FoundGroup[], total: number): string {
	if (groups.every((g) => g.item.method === "rebirth")) {
		return FOUND_HEADLINES.rebirth;
	}
	return `You have ${total} new items`;
}

/** Name with the count, for a screen reader. */
const tileLabel = (group: FoundGroup) => {
	const name = plainText(group.item.name);
	return group.ids.length > 1 ? `${name} x${group.ids.length}` : name;
};

/**
 * The item in Titan's item frame (as in the backpack), with the count in the
 * corner. `item.itemId` is the inventory row, not the catalog item, so the
 * preview card is built from the name, picture and quality alone.
 */
function FoundTile({
	group,
	preview = true,
	size,
}: {
	group: FoundGroup;
	preview?: boolean;
	size: number;
}) {
	const { item } = group;
	const frame = itemFrame(item.quality);
	const count = group.ids.length;
	return (
		<span
			className="item-frame relative flex shrink-0 items-center justify-center p-[10%]"
			data-quality={frame["data-quality"]}
			style={{ ...frame.style, height: size, width: size }}
		>
			<ItemImg
				alt={plainText(item.name)}
				color={item.color}
				image={item.image}
				preview={preview ? { name: item.name } : false}
				quality={item.quality}
				size={size}
			/>
			{count > 1 ? (
				<span className="absolute top-1 right-1 rounded bg-background/90 px-1 font-mono text-[11px] text-foreground tabular-nums">
					x{count}
				</span>
			) : null}
		</span>
	);
}

function StepView({
	group,
	index,
	total,
}: {
	group: FoundGroup;
	index: number;
	total: number;
}) {
	const { item } = group;
	const count = group.ids.length;
	const quality = normalizeQuality(item.quality);
	return (
		<>
			<DialogHeader className="items-center text-center">
				<DialogTitle className="text-balance">
					{headline(item.method, count)}
				</DialogTitle>
				{total > 1 ? (
					<p className="text-muted-foreground text-xs tabular-nums">
						{index + 1} of {total}
					</p>
				) : null}
			</DialogHeader>
			<div className="flex flex-col items-center gap-2 text-center">
				{/* key: each tile gets its own reveal when Next is pressed. */}
				<div className="-my-6" key={group.key}>
					<ItemReveal quality={item.quality} rays={false} size={112}>
						<FoundTile group={group} preview={false} size={112} />
					</ItemReveal>
				</div>
				<RevealLine
					className="flex flex-col items-center gap-1.5"
					key={`${group.key}-name`}
				>
					<p className="font-display font-extrabold text-xl leading-tight">
						<ColouredText text={item.name} />
						{count > 1 ? (
							<span className="text-muted-foreground tabular-nums">
								{` x${count}`}
							</span>
						) : null}
					</p>
					{quality ? <QualityTag quality={quality} /> : null}
					<DialogDescription>
						{item.method === "gift" && item.from
							? `From ${item.from}`
							: FOUND_LINES[item.method]}
					</DialogDescription>
				</RevealLine>
			</div>
		</>
	);
}

function GridView({ groups }: { groups: FoundGroup[] }) {
	const total = groups.reduce((n, g) => n + g.ids.length, 0);
	// The rarest twelve, landing one after another, rarest last.
	const shown = groups.slice(-GRID_LIMIT);
	return (
		<>
			<DialogHeader className="items-center text-center">
				<DialogTitle className="text-balance">
					{gridHeadline(groups, total)}
				</DialogTitle>
				<DialogDescription>
					{shown.length < groups.length
						? `${total} items. The rest are in your backpack.`
						: `${total} items, all in your backpack.`}
				</DialogDescription>
			</DialogHeader>
			<ul className="mx-auto grid grid-cols-4 gap-2">
				{shown.map((group, i) => (
					<li
						className="fade-in-0 zoom-in-50 animate-in duration-300 motion-reduce:animate-none"
						key={group.key}
						style={{ animationDelay: `${i * 70}ms`, animationFillMode: "both" }}
					>
						<FoundTile group={group} size={64} />
						<span className="sr-only">{tileLabel(group)}</span>
					</li>
				))}
			</ul>
		</>
	);
}

export function ItemFoundDialog({
	items,
	onSeen,
}: {
	items: FoundItem[];
	/** Called once, when the window closes, with the ids the player saw. */
	onSeen: (ids: string[]) => void;
}) {
	const groups = groupFound(items);
	const [open, setOpen] = useState(groups.length > 0);
	const [index, setIndex] = useState(0);
	const grid = groups.length > STEP_LIMIT;
	const group = groups[index];
	const last = grid || index >= groups.length - 1;

	const close = () => {
		const seen = grid ? groups : groups.slice(0, index + 1);
		setOpen(false);
		onSeen(seen.flatMap((g) => g.ids));
	};

	if (!group) {
		return null;
	}
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					close();
				}
			}}
			open={open}
		>
			<DialogContent className="sm:max-w-md">
				{grid ? (
					<GridView groups={groups} />
				) : (
					<StepView group={group} index={index} total={groups.length} />
				)}
				<DialogFooter className="max-sm:flex-row max-sm:*:flex-1">
					<Button
						nativeButton={false}
						onClick={close}
						render={<Link href={"/inventory" as Route} prefetch={false} />}
						variant="outline"
					>
						Open backpack
					</Button>
					<Button onClick={() => (last ? close() : setIndex(index + 1))}>
						{last ? "Done" : "Next"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
