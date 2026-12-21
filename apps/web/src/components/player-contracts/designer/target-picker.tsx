"use client";

// A wildcard picker of the Contract Designer (#1003): one button in the task
// sentence ("any weapon", "Rocket launchers", "Scattergun +2") that opens the
// picks in a dialog on a computer and a bottom sheet on a phone. No pick
// means any.
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { cn } from "@hype/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useState } from "react";

import { PickerShell } from "@/components/admin/pickers/picker-shell";

export const PICKER =
	"h-8 rounded-md bg-primary/10 px-2 font-semibold text-primary text-sm outline-none transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring";

export interface PickOption {
	label: string;
	value: string;
}

export interface PickSection {
	max: number;
	onChange: (values: string[]) => void;
	options: PickOption[];
	title: string;
	values: string[];
}

/** A one-tap set of picks for the first section ("Offense"). */
export interface PickShortcut {
	label: string;
	values: string[];
}

/** More options than this get a search box. */
const SEARCH_FROM = 12;

const CHIP =
	"inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-sm transition-colors disabled:opacity-50";

function Section({ query, section }: { query: string; section: PickSection }) {
	const shown = query
		? section.options.filter((o) => o.label.toLowerCase().includes(query))
		: section.options;
	if (shown.length === 0) {
		return null;
	}
	const full = section.values.length >= section.max;
	return (
		<section className="space-y-1.5">
			<h3 className="font-medium text-muted-foreground text-xs">
				{section.title}
				{section.max < section.options.length
					? ` (up to ${section.max})`
					: null}
			</h3>
			<div className="flex flex-wrap gap-1.5">
				{shown.map((o) => {
					const on = section.values.includes(o.value);
					return (
						<button
							aria-pressed={on}
							className={cn(
								CHIP,
								on
									? "border-primary bg-primary/10 font-medium text-primary"
									: "border-border hover:bg-muted"
							)}
							disabled={!on && full}
							key={o.value}
							onClick={() =>
								section.onChange(
									on
										? section.values.filter((v) => v !== o.value)
										: [...section.values, o.value]
								)
							}
							type="button"
						>
							{on ? <CheckIcon className="size-3.5" /> : null}
							{o.label}
						</button>
					);
				})}
			</div>
		</section>
	);
}

export function TargetPicker({
	anyLabel,
	label,
	onClear,
	sections,
	shortcuts = [],
}: {
	/** The button text with no pick: "any weapon". */
	anyLabel: string;
	label: string;
	/** Clear every section at once (back to any). */
	onClear: () => void;
	sections: PickSection[];
	shortcuts?: PickShortcut[];
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const picked = sections.flatMap((s) =>
		s.values.map((v) => s.options.find((o) => o.value === v)?.label ?? v)
	);
	let summary = anyLabel;
	if (picked.length === 1) {
		summary = picked[0] ?? anyLabel;
	} else if (picked.length > 1) {
		summary = `${picked[0]} +${picked.length - 1}`;
	}
	const count = sections.reduce((n, s) => n + s.options.length, 0);
	const first = sections[0];
	return (
		<>
			<button
				aria-label={`${label}: ${picked.length > 0 ? picked.join(", ") : anyLabel}`}
				className={cn(PICKER, "max-w-48 truncate")}
				onClick={() => setOpen(true)}
				type="button"
			>
				{summary}
			</button>
			<PickerShell
				description="Pick one or more. Pick nothing to allow any."
				onOpenChange={(next) => {
					setOpen(next);
					if (!next) {
						setQuery("");
					}
				}}
				open={open}
				title={label}
			>
				{count > SEARCH_FROM ? (
					<Input
						aria-label={`Search ${label.toLowerCase()}`}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search"
						value={query}
					/>
				) : null}
				{first && shortcuts.length > 0 ? (
					<div className="flex flex-wrap gap-1.5">
						{shortcuts.map((s) => (
							<button
								className={cn(CHIP, "border-dashed hover:bg-muted")}
								key={s.label}
								onClick={() => first.onChange(s.values)}
								type="button"
							>
								{s.label}
							</button>
						))}
					</div>
				) : null}
				<div className="max-h-[40dvh] space-y-3 overflow-y-auto">
					{sections.map((s) => (
						<Section
							key={s.title}
							query={query.trim().toLowerCase()}
							section={s}
						/>
					))}
				</div>
				<div className="flex gap-2">
					<Button
						disabled={picked.length === 0}
						onClick={onClear}
						variant="secondary"
					>
						Any
					</Button>
					<Button className="flex-1" onClick={() => setOpen(false)}>
						Done
					</Button>
				</div>
			</PickerShell>
		</>
	);
}
