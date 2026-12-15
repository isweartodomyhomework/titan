"use client";

// Sort and filters of the Player Jobs board, kept in the URL (the page is a
// server component that reads them back).
import {
	PLAYER_CONTRACT_CLASSES,
	PLAYER_CONTRACT_LAW,
	PLAYER_CONTRACT_LAW_CODES,
	PLAYER_CONTRACT_SORTS,
	type PlayerContractSort,
} from "@hype/contracts/player-contract-rules";
import { OptionSelect } from "@hype/ui/components/option-select";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import type { Route } from "next";
import { useRouter } from "next/navigation";

const SORT_LABEL: Record<PlayerContractSort, string> = {
	ending: "Ending soon",
	newest: "Newest",
	reward: "Reward",
	slots: "Slots left",
};

const MIN_REWARDS = [0, 500, 2000, 10_000, 50_000];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function BoardControls({
	query,
}: {
	query: Partial<Record<string, string>>;
}) {
	const router = useRouter();
	const go = (key: string, value: string) => {
		const qs = new URLSearchParams(
			Object.entries(query).filter(
				(e): e is [string, string] => typeof e[1] === "string"
			)
		);
		if (value) {
			qs.set(key, value);
		} else {
			qs.delete(key);
		}
		qs.delete("page");
		router.push(`/workshop/contracts?${qs.toString()}` as Route);
	};
	return (
		<div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/50 p-2">
			<ToggleGroup
				aria-label="Sort"
				onValueChange={(v) => {
					const [next] = v as string[];
					if (next) {
						go("sort", next === "newest" ? "" : next);
					}
				}}
				size="sm"
				value={[query.sort ?? "newest"]}
			>
				{PLAYER_CONTRACT_SORTS.map((s) => (
					<ToggleGroupItem key={s} value={s}>
						{SORT_LABEL[s]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
			<div className="ml-auto flex flex-wrap gap-2">
				<OptionSelect
					aria-label="Objective"
					className="w-44"
					onValueChange={(next) => go("code", next)}
					options={[
						{ label: "Any objective", value: "" },
						...PLAYER_CONTRACT_LAW_CODES.map((c) => ({
							label: PLAYER_CONTRACT_LAW[c].label,
							value: c,
						})),
					]}
					value={query.code ?? ""}
				/>
				<OptionSelect
					aria-label="Class"
					className="w-36"
					onValueChange={(next) => go("class", next)}
					options={[
						{ label: "Any class", value: "" },
						...PLAYER_CONTRACT_CLASSES.map((c) => ({
							label: cap(c),
							value: c,
						})),
					]}
					value={query.class ?? ""}
				/>
				<OptionSelect
					aria-label="Smallest reward"
					className="w-36"
					onValueChange={(next) => go("minRewardCents", next)}
					options={MIN_REWARDS.map((c) => ({
						label: c === 0 ? "Any reward" : `$${c / 100} or more`,
						value: c === 0 ? "" : String(c),
					}))}
					value={query.minRewardCents ?? ""}
				/>
			</div>
		</div>
	);
}
