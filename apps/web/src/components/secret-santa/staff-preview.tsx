"use client";

import {
	SANTA_GIFT_MAX_ITEMS,
	type SantaEventView,
	type SantaGiftableList,
	type SantaParcelItem,
	type SantaPerson,
	type SantaViewer,
} from "@hype/contracts/secret-santa";
import { Button, buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { QueryError } from "@/components/site/query-state";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

import type { OpenedGift } from "./opening-parts";
import { OpeningStage } from "./opening-stage";
import { SANTA_KEY } from "./use-santa";

/** The staff panel's link: the page with the preview open, scrolled to it. */
export const PREVIEW_HREF =
	"/secret-santa?preview=opening#opening-preview" as Route;
const PAGE_HREF = "/secret-santa" as Route;

/** The most valuable copies, the most a real gift can hold. */
export function previewItems(list: SantaParcelItem[]): SantaParcelItem[] {
	return [...list]
		.sort((a, b) => b.valueCents - a.valueCents)
		.slice(0, SANTA_GIFT_MAX_ITEMS);
}

/**
 * Staff: the whole opening-day sequence before opening day, with real items
 * and nothing moved. The items are the staff member's own gift when they put
 * one in, else the most valuable copies in their inventory; the sender shown
 * is themselves. Opened from the staff panel (`?preview=opening`), so it
 * stays open across Back and Forward.
 */
export function StaffOpeningPreview({
	event,
	viewer,
}: {
	event: SantaEventView;
	viewer: SantaViewer;
}) {
	const on = useSearchParams().get("preview") === "opening";
	const own = viewer.outgoing?.items.length ? viewer.outgoing : null;
	const { data: me } = useMe();
	const [round, setRound] = useState(0);
	const list = useQuery({
		enabled: on && !own,
		queryFn: () => api.get<SantaGiftableList>("/api/secret-santa/giftable"),
		queryKey: [...SANTA_KEY, "giftable"],
	});
	if (!on) {
		return null;
	}
	const profile = me?.profile;
	const santa: SantaPerson | null = profile
		? {
				avatar: profile.avatar,
				name: profile.name,
				profileHref: `/u/${profile.steamId}`,
			}
		: null;
	const items = own ? own.items : previewItems(list.data?.items ?? []);
	const gift: OpenedGift = {
		card: own?.card || null,
		items,
		paper: own?.paper ?? "candy",
		santa,
	};
	let body = (
		<OpeningStage
			footer={
				<Button
					onClick={() => setRound(round + 1)}
					type="button"
					variant="ghost"
				>
					Wrap it again
				</Button>
			}
			key={round}
			label="Opening preview"
			onOpen={() => Promise.resolve(gift)}
			opened={null}
			paper={gift.paper}
			readyHint="Or tap the parcel. A preview: nothing is opened or moved."
			year={event.year}
		/>
	);
	if (!own && list.error) {
		body = (
			<QueryError
				error={list.error}
				onRetry={list.refetch}
				title="Couldn't load your items"
			/>
		);
	} else if (!own && list.isPending) {
		body = (
			<p className="text-muted-foreground" role="status">
				Loading your items
			</p>
		);
	} else if (items.length === 0) {
		body = (
			<p className="text-muted-foreground">
				Your inventory has no items to preview with.
			</p>
		);
	}
	return (
		<section
			aria-labelledby="opening-preview-title"
			className="scroll-mt-20 space-y-4 rounded-2xl bg-card p-4 sm:p-6"
			id="opening-preview"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="space-y-1">
					<h2
						className="font-display font-extrabold text-2xl uppercase leading-none"
						id="opening-preview-title"
					>
						Opening preview
					</h2>
					<p className="max-w-prose text-muted-foreground text-sm">
						Only staff see this. It plays the opening day sequence with{" "}
						{own
							? "the items of the gift you put in"
							: "the most valuable items in your inventory"}
						, with you as the sender. Nothing is opened or moved.
					</p>
				</div>
				<Link
					className={cn(buttonVariants({ variant: "outline" }))}
					href={PAGE_HREF}
				>
					Close preview
				</Link>
			</div>
			{body}
		</section>
	);
}
