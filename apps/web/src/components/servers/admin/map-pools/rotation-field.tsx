"use client";

import {
	type ParsedRotation,
	POOL_MAP_HINT,
} from "@hype/contracts/staff-map-pools";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";

import { countLabel } from "@/lib/format";

const SHOWN_INVALID = 8;

/** What was found in the text: how many maps, and the lines left out. */
function RotationResult({
	parsed,
	known,
}: {
	parsed: ParsedRotation;
	known: number;
}) {
	const left = [
		known > 0 ? `${known} already in the pool` : "",
		parsed.repeated > 0 ? countLabel(parsed.repeated, "repeated line") : "",
	].filter(Boolean);
	return (
		<div aria-live="polite" className="space-y-2 text-sm" role="status">
			<p className="rounded-lg bg-tint px-3 py-2">
				<span className="font-semibold tabular-nums">
					{countLabel(parsed.entries.length - known, "map")}
				</span>{" "}
				{parsed.groups > 0 ? `in ${countLabel(parsed.groups, "group")} ` : ""}
				to add{left.length > 0 ? `, ${left.join(" and ")} left out` : ""}.
			</p>
			{parsed.invalid.length > 0 ? (
				<div className="rounded-lg bg-destructive/10 px-3 py-2">
					<p className="font-medium text-destructive">
						{parsed.invalid.length === 1
							? "1 line is not a map name and is left out:"
							: `${parsed.invalid.length} lines are not map names and are left out:`}
					</p>
					<ul className="mt-1 space-y-0.5 break-all">
						{parsed.invalid.slice(0, SHOWN_INVALID).map((line, n) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: the same bad line can be pasted twice
							<li key={`${n}-${line}`}>{line}</li>
						))}
						{parsed.invalid.length > SHOWN_INVALID ? (
							<li className="text-muted-foreground">
								and {parsed.invalid.length - SHOWN_INVALID} more
							</li>
						) : null}
					</ul>
				</div>
			) : null}
		</div>
	);
}

/**
 * A box for map names, one per line: typed, or the whole text of a server's
 * rotation file (mapcycle.txt, or umc_mapcycle.txt with its groups).
 * Comments and repeated lines are left out, and it says so.
 */
export function RotationField({
	id,
	label,
	hint,
	parsed,
	known = 0,
	value,
	onChange,
}: {
	id: string;
	label: string;
	hint: string;
	parsed: ParsedRotation;
	/** How many of the maps are in the pool already. */
	known?: number;
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<>
			<Field>
				<FieldLabel htmlFor={id}>{label}</FieldLabel>
				<Textarea
					className="max-h-52 tabular-nums"
					id={id}
					onChange={(e) => onChange(e.target.value)}
					placeholder={"mvm_ghost_town\ncp_dustbowl"}
					rows={5}
					spellCheck={false}
					value={value}
				/>
				<FieldDescription>
					{hint} {POOL_MAP_HINT}.
				</FieldDescription>
			</Field>
			{value.trim() ? <RotationResult known={known} parsed={parsed} /> : null}
		</>
	);
}
