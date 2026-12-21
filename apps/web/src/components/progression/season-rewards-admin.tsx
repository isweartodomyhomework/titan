"use client";

// Admin: who a finished season paid. One row per top 100 place, with the
// reward it got, or why it was skipped (banned or deleted account). The
// payout itself runs in the season-rollover job, once per season and player.
import type { SeasonsResponse } from "@hype/contracts/progression";
import {
	placeText,
	type SeasonPayoutRow,
	type SeasonPayoutsResponse,
	seasonRewardText,
} from "@hype/contracts/season-rewards";
import { Badge } from "@hype/ui/components/badge";
import { OptionSelect } from "@hype/ui/components/option-select";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api-client";
import { formatDateTime, formatNumberFull } from "@/lib/format";

import { Section, SectionEmpty } from "./section";

const SKIP_TEXT: Record<NonNullable<SeasonPayoutRow["skip"]>, string> = {
	banned: "Skipped: banned",
	deleted: "Skipped: account gone",
	excluded: "Skipped: left out of seasons",
};

function totalsText(t: SeasonPayoutsResponse["totals"]): string {
	return `${formatNumberFull(t.paid)} paid: ${formatNumberFull(t.gems)} gems, $${formatNumberFull(t.creditsCents / 100)}, ${formatNumberFull(t.xp)} XP and ${formatNumberFull(t.chests)} chests`;
}

function statusText(data: SeasonPayoutsResponse): string {
	if (data.season.status === "active") {
		return "Still running. The top 100 are paid when it ends.";
	}
	return data.season.rewardsPaidAt
		? `Paid ${formatDateTime(data.season.rewardsPaidAt)}. ${totalsText(data.totals)}.`
		: "Ended. The payout runs within minutes, in the season-rollover job.";
}

function PayoutRows({ rows }: { rows: SeasonPayoutRow[] }) {
	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="w-16">Place</TableHead>
					<TableHead>Player</TableHead>
					<TableHead>Reward</TableHead>
					<TableHead className="w-40">When</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{rows.map((r) => (
					<TableRow key={`${r.rank}-${r.player.steamId}`}>
						<TableCell className="font-mono">{placeText(r.rank)}</TableCell>
						<TableCell>
							<Link
								className="font-medium hover:underline"
								href={`/u/${r.player.steamId}` as Route}
							>
								{r.player.name}
							</Link>
						</TableCell>
						<TableCell className="whitespace-normal">
							{r.status === "paid" && r.reward ? (
								seasonRewardText(r.reward)
							) : (
								<Badge variant="outline">
									{r.skip ? SKIP_TEXT[r.skip] : "Skipped"}
								</Badge>
							)}
						</TableCell>
						<TableCell className="text-muted-foreground">
							{formatDateTime(r.at)}
						</TableCell>
					</TableRow>
				))}
			</TableBody>
		</Table>
	);
}

export function SeasonRewardsAdmin() {
	const seasons = useQuery({
		queryFn: () => api.get<SeasonsResponse>("/api/progression/seasons"),
		queryKey: ["progression", "seasons"],
	});
	const items = seasons.data?.items ?? [];
	const [picked, setPicked] = useState<string>("");
	const number = picked || (items[0] ? String(items[0].number) : "");
	const payouts = useQuery({
		enabled: number !== "",
		queryFn: () =>
			api.get<SeasonPayoutsResponse>(
				`/api/progression/admin/seasons/${number}/rewards`
			),
		queryKey: ["progression-admin", "season-rewards", number],
	});
	const { data } = payouts;

	return (
		<Section
			action={
				items.length > 0 ? (
					<OptionSelect
						aria-label="Season"
						className="w-44"
						onValueChange={setPicked}
						options={items.map((s) => ({
							label: `Season ${s.number}: ${s.name}`,
							value: String(s.number),
						}))}
						value={number}
					/>
				) : null
			}
			description={data ? statusText(data) : "Top 100 payouts per season."}
			title="Season rewards"
		>
			{payouts.isError || seasons.isError ? (
				<SectionEmpty>Could not load the payouts.</SectionEmpty>
			) : null}
			{data && data.items.length === 0 ? (
				<SectionEmpty>Nobody has been paid for this season.</SectionEmpty>
			) : null}
			{data && data.items.length > 0 ? <PayoutRows rows={data.items} /> : null}
			{data || payouts.isError || seasons.isError ? null : (
				<SectionEmpty>Loading...</SectionEmpty>
			)}
		</Section>
	);
}
