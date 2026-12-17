"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuRadioGroup,
	DropdownMenuRadioItem,
	DropdownMenuTrigger,
} from "@hype/ui/components/dropdown-menu";
import { CheckIcon, ShieldIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import {
	type ComponentProps,
	cloneElement,
	type ReactElement,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { type FeedTab, TAB_LABEL } from "./feed-tabs";

interface FilterMenuProps {
	filters: FeedTab[];
	/** Offer the way to a guild (phones; wider screens have it in the bar). */
	findGuild: boolean;
	onPick: (tab: FeedTab) => void;
	trigger: ReactElement<ComponentProps<"button">>;
	value: FeedTab;
}

const TITLE = "Recent posts";
const nameOf = (filter: FeedTab) =>
	filter === "recent" ? "Everything" : TAB_LABEL[filter];

const PHONE = "(max-width: 767px)";
const onPhoneChange = (notify: () => void) => {
	const query = window.matchMedia(PHONE);
	query.addEventListener("change", notify);
	return () => query.removeEventListener("change", notify);
};

const ROW =
	"flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring";

function FilterSheet({
	filters,
	findGuild,
	onPick,
	trigger,
	value,
}: FilterMenuProps) {
	const [open, setOpen] = useState(true);
	const button = useRef<HTMLButtonElement>(null);
	const list = useRef<HTMLDivElement>(null);
	return (
		<>
			{cloneElement(trigger, {
				"aria-expanded": open,
				"aria-haspopup": "dialog",
				onClick: () => setOpen(true),
				ref: button,
			})}
			<BottomSheet
				className="max-h-fit"
				finalFocus={button}
				initialFocus={() =>
					list.current?.querySelector<HTMLElement>("[aria-pressed=true]") ??
					true
				}
				onOpenChange={setOpen}
				open={open}
				title={TITLE}
			>
				<SheetBody className="flex-auto px-2 pt-2 pb-4">
					<div ref={list}>
						{filters.map((filter) => (
							<button
								aria-pressed={filter === value}
								className={ROW}
								key={filter}
								onClick={() => {
									setOpen(false);
									onPick(filter);
								}}
								type="button"
							>
								<span className="flex-1">{nameOf(filter)}</span>
								{filter === value ? (
									<CheckIcon aria-hidden="true" className="size-4" />
								) : null}
							</button>
						))}
						{findGuild ? (
							<Link
								className={`${ROW} font-semibold text-brand-text`}
								href={"/guilds/discover" as Route}
							>
								<ShieldIcon aria-hidden="true" className="size-4" />
								Find a guild
							</Link>
						) : null}
					</div>
				</SheetBody>
			</BottomSheet>
		</>
	);
}

function FilterDropdown({ filters, onPick, trigger, value }: FilterMenuProps) {
	return (
		<DropdownMenu defaultOpen>
			<DropdownMenuTrigger render={trigger} />
			<DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="px-2.5">{TITLE}</DropdownMenuLabel>
					<DropdownMenuRadioGroup
						onValueChange={(next) => onPick(next as FeedTab)}
						value={value}
					>
						{filters.map((filter) => (
							<DropdownMenuRadioItem
								className="rounded-lg py-2 pl-2.5 text-[15px]"
								closeOnClick
								key={filter}
								value={filter}
							>
								{nameOf(filter)}
							</DropdownMenuRadioItem>
						))}
					</DropdownMenuRadioGroup>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

/**
 * Recent, narrowed to the players you follow, to what players wrote or to
 * news: a drop menu, on phones a drawer. A chunk of its own: feed-bar.tsx
 * draws the button and mounts this, open, on its first press (see
 * core/lazy-menu.tsx).
 */
export function FeedFilterMenu(props: FilterMenuProps) {
	const phone = useSyncExternalStore(
		onPhoneChange,
		() => window.matchMedia(PHONE).matches,
		() => false
	);
	return phone ? <FilterSheet {...props} /> : <FilterDropdown {...props} />;
}
