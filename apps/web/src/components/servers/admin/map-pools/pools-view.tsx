"use client";

import type {
	MapPoolList,
	MapPoolSummary,
	PoolServer,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ChevronRightIcon, ListOrderedIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { EmptyState, Panel, PanelTitle } from "@/components/admin/kit/surface";
import { RelativeTime } from "@/components/site/relative-time";
import { countLabel } from "@/lib/format";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { CreatePoolDialog } from "./create-pool-dialog";
import { poolHref, poolListQuery } from "./pool-queries";
import { serverState } from "./pool-server-state";

function PoolCard({ pool }: { pool: MapPoolSummary }) {
	const servers = pool.serverIds.length;
	return (
		<li>
			<Link
				className="flex items-center gap-3 rounded-xl bg-card p-4 outline-none transition-colors hover:bg-tint-strong focus-visible:ring-2 focus-visible:ring-ring"
				href={poolHref(pool.id)}
			>
				<div className="min-w-0 flex-1 space-y-1">
					<p className="break-words font-semibold">{pool.name}</p>
					{pool.description ? (
						<p className="line-clamp-2 text-muted-foreground text-sm">
							{pool.description}
						</p>
					) : null}
					<p className="text-muted-foreground text-sm tabular-nums">
						{countLabel(pool.mapCount, "map")}, version {pool.revision}
						{pool.updatedAt ? (
							<>
								, saved <RelativeTime date={pool.updatedAt} />
							</>
						) : null}
					</p>
				</div>
				<StatusPill tone={servers > 0 ? "good" : "neutral"}>
					{servers > 0 ? `On ${countLabel(servers, "server")}` : "Not in use"}
				</StatusPill>
				<ChevronRightIcon
					aria-hidden
					className="size-4 shrink-0 text-muted-foreground"
				/>
			</Link>
		</li>
	);
}

function ServerRow({
	server,
	pool,
}: {
	server: PoolServer;
	pool: MapPoolSummary | undefined;
}) {
	const state = serverState(server, pool);
	return (
		<li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 py-2.5">
			<div className="min-w-0">
				<p className="break-all font-medium text-sm">
					{server.address}{" "}
					<span className="font-normal text-muted-foreground">
						{server.region}
						{server.enabled ? "" : ", switched off"}
					</span>
				</p>
				{pool ? (
					<Link
						className="text-muted-foreground text-sm underline-offset-4 hover:text-foreground hover:underline"
						href={poolHref(pool.id)}
					>
						{pool.name}
					</Link>
				) : null}
			</div>
			<StatusPill tone={state.tone}>{state.label}</StatusPill>
		</li>
	);
}

function ServersPanel({ data }: { data: MapPoolList }) {
	const pools = new Map(data.items.map((pool) => [pool.id, pool]));
	return (
		<Panel aria-label="Servers">
			<PanelTitle
				hint="A server without a pool keeps the rotation file it has."
				title="Servers"
			/>
			{data.servers.length > 0 ? (
				<ul className="mt-2">
					{data.servers.map((server) => (
						<ServerRow
							key={server.id}
							pool={server.poolId ? pools.get(server.poolId) : undefined}
							server={server}
						/>
					))}
				</ul>
			) : (
				<p className="mt-3 text-muted-foreground text-sm">
					No game servers are registered.
				</p>
			)}
		</Panel>
	);
}

/** Every map pool, and which pool each game server plays. */
export function MapPoolsView({ canEdit }: { canEdit: boolean }) {
	const pools = useQuery(poolListQuery);
	const [creating, setCreating] = useState(false);
	const create = canEdit ? (
		<Button onClick={() => setCreating(true)}>
			<PlusIcon data-icon="inline-start" />
			New pool
		</Button>
	) : null;
	const { data } = pools;
	if (!data) {
		return pools.error ? (
			<LoadError
				error={pools.error}
				onRetry={() => pools.refetch()}
				title="Could not load the map pools"
			/>
		) : (
			<SkeletonRows className="h-24 rounded-xl" count={4} />
		);
	}
	return (
		<div className="space-y-5">
			{data.items.length > 0 ? (
				<>
					<PanelTitle
						actions={create}
						title={countLabel(data.items.length, "pool")}
					/>
					<ul aria-label="Map pools" className="space-y-2">
						{data.items.map((pool) => (
							<PoolCard key={pool.id} pool={pool} />
						))}
					</ul>
				</>
			) : (
				<EmptyState
					action={create}
					hint={
						canEdit
							? "Start one from a server's rotation file, then pick the servers that play it."
							: "An admin makes the pools. Servers play their own rotation files until then."
					}
					icon={ListOrderedIcon}
					title="No map pools yet"
				/>
			)}
			<ServersPanel data={data} />
			{canEdit ? (
				<CreatePoolDialog onOpenChange={setCreating} open={creating} />
			) : null}
		</div>
	);
}
