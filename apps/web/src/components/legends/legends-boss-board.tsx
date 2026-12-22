"use client";

import type {
	LegendBoard,
	LegendBoardSort,
	LegendSortOrder,
} from "@hype/contracts/legends-stats";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import Link from "next/link";

import { Num } from "@/components/core/num";
import { profileHref } from "@/components/site/user-chip";
import { api } from "@/lib/api-client";

import type { BossState } from "./legends-boss-url";
import { LegendsHuntTime } from "./legends-hunt-time";

/** Players per page of the board. */
export const BOSS_BOARD_PAGE = 25;

const COLUMNS: readonly { label: string; sort: LegendBoardSort }[] = [
	{ label: "Damage", sort: "damage" },
	{ label: "Kills", sort: "kills" },
	{ label: "Assists", sort: "assists" },
	{ label: "Übers", sort: "ubers" },
	{ label: "Robot kills", sort: "legendKills" },
	{ label: "Last hit", sort: "lastAt" },
];

function percent(share: number): string {
	return `${Math.round(share * 1000) / 10}%`;
}

function SortHead({
	active,
	label,
	onSort,
	order,
}: {
	active: boolean;
	label: string;
	onSort: () => void;
	order: LegendSortOrder;
}) {
	const Icon = order === "asc" ? ArrowUpIcon : ArrowDownIcon;
	let ariaSort: "ascending" | "descending" | undefined;
	if (active) {
		ariaSort = order === "asc" ? "ascending" : "descending";
	}
	return (
		<th aria-sort={ariaSort} scope="col">
			<button className="rotl-boss-sort" onClick={onSort} type="button">
				{label}
				{active ? <Icon aria-hidden="true" className="size-3.5" /> : null}
			</button>
		</th>
	);
}

/**
 * The legend's full leaderboard (GET /api/legends/stats/:slot/players), a
 * page at a time, sorted by any column; the rank is always by damage.
 */
export function BossBoard({
	order,
	page,
	set,
	slot,
	sort,
}: {
	order: LegendSortOrder;
	page: number;
	set: (next: Partial<BossState>) => void;
	slot: number;
	sort: LegendBoardSort;
}) {
	const { data, isError, isFetched } = useQuery({
		placeholderData: keepPreviousData,
		queryFn: () =>
			api.get<LegendBoard>(`/api/legends/stats/${slot}/players`, {
				limit: BOSS_BOARD_PAGE,
				order,
				page,
				sort,
			}),
		queryKey: ["legends", "stats", slot, "players", sort, order, page],
		retry: 1,
	});
	if (isError) {
		return <p className="rotl-board-empty">The leaderboard did not load.</p>;
	}
	if (!(isFetched && data)) {
		return <div aria-busy="true" className="rotl-boss-wait" />;
	}
	const onSort = (next: LegendBoardSort) =>
		set({
			order: next === sort && order === "desc" ? "asc" : "desc",
			page: 1,
			sort: next,
		});
	const pages = Math.max(1, data.pages);
	return (
		<div className="rotl-boss-board">
			<div className="rotl-boss-scroll scroll-fade-x">
				<table className="rotl-boss-table">
					<thead>
						<tr>
							<th scope="col">#</th>
							<th scope="col">Player</th>
							{COLUMNS.map((c) => (
								<SortHead
									active={c.sort === sort}
									key={c.sort}
									label={c.label}
									onSort={() => onSort(c.sort)}
									order={order}
								/>
							))}
						</tr>
					</thead>
					<tbody>
						{data.items.map((row) => {
							const href = profileHref(row.player.steamId);
							return (
								<tr key={`${row.rank}-${row.player.steamId ?? row.firstAt}`}>
									<td className="rotl-boss-rank">{row.rank}</td>
									<td className="rotl-boss-player">
										{href ? (
											<Link href={href}>{row.player.name}</Link>
										) : (
											row.player.name
										)}
									</td>
									<td>
										<Num value={row.damage} />
										<small>{percent(row.share)}</small>
									</td>
									<td>
										<Num value={row.kills} />
									</td>
									<td>
										<Num value={row.assists} />
									</td>
									<td>
										<Num value={row.ubers} />
									</td>
									<td>
										<Num value={row.legendKills} />
									</td>
									<td>
										<LegendsHuntTime value={row.lastAt} />
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
			{pages > 1 ? (
				<nav aria-label="Leaderboard pages" className="rotl-boss-pager">
					<button
						className="rotl-boss-chip"
						disabled={page <= 1}
						onClick={() => set({ page: page - 1 })}
						type="button"
					>
						Previous
					</button>
					<span>
						{Math.min(page, pages)} / {pages}
					</span>
					<button
						className="rotl-boss-chip"
						disabled={page >= pages}
						onClick={() => set({ page: page + 1 })}
						type="button"
					>
						Next
					</button>
				</nav>
			) : null}
		</div>
	);
}
