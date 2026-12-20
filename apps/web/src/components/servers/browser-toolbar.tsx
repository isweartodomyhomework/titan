"use client";

import { Input } from "@hype/ui/components/input";
import { OptionSelect } from "@hype/ui/components/option-select";
import { SearchIcon, StarIcon, XIcon } from "lucide-react";

import { PhoneFilters } from "@/components/site/phone-filters";

import { type Filters, type Kind, SORTS } from "./browser-model";
import { Chip } from "./chip";

const SORT_OPTIONS = SORTS.map((s) => ({ label: s.label, value: s.key }));

type Change = (patch: Partial<Filters>) => void;

/** The two switches: has players and has room. */
function Switches({
	filters,
	onChange,
}: {
	filters: Filters;
	onChange: Change;
}) {
	return (
		<>
			<Chip
				onPress={() => onChange({ hasPlayers: !filters.hasPlayers })}
				pressed={filters.hasPlayers}
			>
				Has players
			</Chip>
			<Chip
				onPress={() => onChange({ hasRoom: !filters.hasRoom })}
				pressed={filters.hasRoom}
			>
				Has room
			</Chip>
		</>
	);
}

/** Favourites (signed in), All and the kind tabs. */
function WhichServers({
	filters,
	kinds,
	total,
	favorites,
	onChange,
}: {
	filters: Filters;
	kinds: readonly { count: number; key: Kind; label: string }[];
	total: number;
	favorites: number | null;
	onChange: Change;
}) {
	return (
		<fieldset
			aria-label="Which servers"
			className="flex min-w-0 flex-wrap gap-1.5"
		>
			{favorites === null ? null : (
				<>
					<Chip
						onPress={() => onChange({ favorites: !filters.favorites })}
						pressed={filters.favorites}
					>
						<StarIcon aria-hidden="true" className="size-3.5" />
						Favourites
						<span className="text-xs tabular-nums opacity-60">{favorites}</span>
					</Chip>
					<span
						aria-hidden="true"
						className="mx-0.5 my-1.5 w-px shrink-0 bg-border"
					/>
				</>
			)}
			<Chip
				onPress={() => onChange({ favorites: false, kind: "" })}
				pressed={filters.kind === "" && !filters.favorites}
			>
				All
				<span className="text-xs tabular-nums opacity-60">{total}</span>
			</Chip>
			{kinds.map((k) => (
				<Chip
					key={k.key}
					onPress={() =>
						onChange({ kind: filters.kind === k.key ? "" : k.key })
					}
					pressed={filters.kind === k.key}
				>
					{k.label}
					<span className="text-xs tabular-nums opacity-60">{k.count}</span>
				</Chip>
			))}
		</fieldset>
	);
}

/**
 * Search, kind tabs, two switches and the order of the server list. Signed
 * in, Favourites leads the tabs: it narrows the list to the player's
 * favourites, with whatever else is picked. On a phone the switches and the
 * tabs open from a Filters button in the shared sheet from the bottom; the
 * search and the order stay in the row.
 */
export function BrowserToolbar({
	filters,
	kinds,
	total,
	favorites,
	onChange,
}: {
	filters: Filters;
	kinds: readonly { count: number; key: Kind; label: string }[];
	/** Servers the other filters leave, the count on "All" (Favourites aside). */
	total: number;
	/** Favourites up that the other filters leave; null hides the filter (signed out). */
	favorites: number | null;
	onChange: Change;
}) {
	const hasTabs = kinds.length > 0 || favorites !== null;
	const active =
		(filters.hasPlayers ? 1 : 0) +
		(filters.hasRoom ? 1 : 0) +
		(filters.favorites ? 1 : 0) +
		(filters.kind ? 1 : 0);
	const tabs = { favorites, filters, kinds, onChange, total };
	return (
		<div className="space-y-2.5">
			<div className="flex flex-wrap items-center gap-2">
				<div className="relative min-w-52 flex-1 md:max-w-sm">
					<SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						aria-label="Search servers"
						className="pr-8 pl-8"
						onChange={(e) => onChange({ query: e.target.value })}
						placeholder="Search a gamemode, map or place"
						type="search"
						value={filters.query}
					/>
					{filters.query ? (
						<button
							aria-label="Clear search"
							className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-tint-strong hover:text-foreground"
							onClick={() => onChange({ query: "" })}
							type="button"
						>
							<XIcon className="size-3.5" />
						</button>
					) : null}
				</div>
				<div className="flex items-center gap-2 md:ml-auto">
					<PhoneFilters
						active={active}
						className="rounded-full md:hidden"
						onClear={() =>
							onChange({
								favorites: false,
								hasPlayers: false,
								hasRoom: false,
								kind: "",
							})
						}
						showLabel="Show servers"
					>
						<div className="flex flex-wrap gap-1.5">
							<Switches filters={filters} onChange={onChange} />
						</div>
						{hasTabs ? <WhichServers {...tabs} /> : null}
					</PhoneFilters>
					<div className="hidden items-center gap-2 md:flex">
						<Switches filters={filters} onChange={onChange} />
					</div>
					<OptionSelect
						aria-label="Order"
						className="rounded-full pl-3"
						onValueChange={(v) => onChange({ sort: v })}
						options={SORT_OPTIONS}
						value={filters.sort}
					/>
				</div>
			</div>
			{hasTabs ? (
				<div className="hidden md:block">
					<WhichServers {...tabs} />
				</div>
			) : null}
		</div>
	);
}
