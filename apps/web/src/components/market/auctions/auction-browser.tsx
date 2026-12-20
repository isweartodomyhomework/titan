"use client";

import { ITEM_QUALITIES } from "@hype/contracts/items";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "@hype/ui/components/empty";
import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { GavelIcon } from "lucide-react";
import type { Route } from "next";
import { useMemo, useState } from "react";

import { PhoneFilters } from "@/components/site/phone-filters";
import { countLabel } from "@/lib/format";

import { AuctionCard } from "./auction-card";
import {
	AUCTION_FILTERS,
	AUCTION_SORTS,
	type AuctionFilter,
	type AuctionSort,
	browseAuctions,
} from "./auction-list";
import type { Auction } from "./types";

/** Cards in the first grid row at the widest breakpoint. */
const FIRST_ROW = 5;

/** All, ending soon, no bids or buyout. */
function ShowToggles({
	filter,
	onFilter,
}: {
	filter: AuctionFilter;
	onFilter: (next: AuctionFilter) => void;
}) {
	return (
		<ToggleGroup
			aria-label="Show"
			className="flex-wrap"
			onValueChange={(value) => {
				if (value[0]) {
					onFilter(value[0] as AuctionFilter);
				}
			}}
			size="sm"
			value={[filter]}
			variant="outline"
		>
			{AUCTION_FILTERS.map((f) => (
				<ToggleGroupItem
					className="aria-pressed:bg-brand aria-pressed:text-brand-foreground aria-pressed:hover:bg-brand"
					key={f.value}
					value={f.value}
				>
					{f.label}
				</ToggleGroupItem>
			))}
		</ToggleGroup>
	);
}

/** The quality of the item up for auction, or every quality. */
function QualitySelect({
	quality,
	onQuality,
	className,
}: {
	quality: string;
	onQuality: (next: string) => void;
	className?: string;
}) {
	return (
		<OptionSelect
			aria-label="Quality"
			className={className}
			onValueChange={onQuality}
			options={[
				{ label: "Every quality", value: "" },
				...ITEM_QUALITIES.map((q) => ({ label: q, value: q })),
			]}
			value={quality}
		/>
	);
}

/**
 * Every running auction, the ones that end soonest first. Search by name,
 * narrow to ending soon, no bids or buyout, pick a quality and an order. On
 * a phone the narrowing and the quality open from a Filters button in the
 * shared sheet from the bottom; the search and the order stay in the row.
 */
export function AuctionBrowser({
	auctions,
	now,
	hrefOf,
}: {
	auctions: Auction[];
	now: number;
	hrefOf: (auction: Auction) => Route;
}) {
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<AuctionFilter>("all");
	const [quality, setQuality] = useState("");
	const [sort, setSort] = useState<AuctionSort>("ending");
	const shown = useMemo(
		() => browseAuctions(auctions, { filter, quality, search, sort }, now),
		[auctions, filter, quality, search, sort, now]
	);
	const narrowed = search !== "" || filter !== "all" || quality !== "";

	return (
		<div className="space-y-3">
			<div className="flex flex-wrap items-center gap-2">
				<Input
					aria-label="Search auctions"
					className="w-full sm:max-w-56"
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search auctions…"
					value={search}
				/>
				<div className="hidden md:contents">
					<ShowToggles filter={filter} onFilter={setFilter} />
				</div>
				<div className="flex gap-2 max-md:w-full md:ml-auto">
					<PhoneFilters
						active={(filter === "all" ? 0 : 1) + (quality ? 1 : 0)}
						onClear={() => {
							setFilter("all");
							setQuality("");
						}}
						showLabel={`Show ${countLabel(shown.length, "auction")}`}
					>
						<ShowToggles filter={filter} onFilter={setFilter} />
						<QualitySelect
							className="w-full"
							onQuality={setQuality}
							quality={quality}
						/>
					</PhoneFilters>
					<div className="hidden md:block">
						<QualitySelect onQuality={setQuality} quality={quality} />
					</div>
					<div className="max-md:flex-1">
						<OptionSelect
							aria-label="Sort by"
							onValueChange={(next) => setSort(next as AuctionSort)}
							options={AUCTION_SORTS}
							value={sort}
						/>
					</div>
				</div>
			</div>
			<p
				aria-live="polite"
				className="text-muted-foreground text-xs"
				role="status"
			>
				{countLabel(shown.length, "auction")}
				{narrowed ? " match" : " running"}
			</p>
			{shown.length === 0 ? (
				<Empty className="bg-card">
					<EmptyHeader>
						<EmptyMedia variant="icon">
							<GavelIcon />
						</EmptyMedia>
						<EmptyTitle>No auctions found.</EmptyTitle>
						<EmptyDescription>
							{narrowed
								? "No running auction matches. Clear the search or the filters."
								: "Nothing is up for auction right now. Start one from your inventory."}
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			) : (
				<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
					{shown.map((auction, index) => (
						<AuctionCard
							auction={auction}
							href={hrefOf(auction)}
							key={auction.id}
							now={now}
							priority={index < FIRST_ROW}
						/>
					))}
				</div>
			)}
		</div>
	);
}
