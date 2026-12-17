"use client";

import type {
	MapPool,
	MapPoolList,
	PoolServer,
} from "@hype/contracts/staff-map-pools";
import { Checkbox } from "@hype/ui/components/checkbox";
import { Spinner } from "@hype/ui/components/spinner";
import { useMutation } from "@tanstack/react-query";
import { useId, useState } from "react";

import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { RelativeTime } from "@/components/site/relative-time";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { POOLS_API, useKeepPool } from "./pool-queries";
import { assignText, serverState } from "./pool-server-state";

function ServerRow({
	server,
	pool,
	otherPool,
	checked,
	canEdit,
	onCheck,
}: {
	server: PoolServer;
	pool: MapPool;
	/** The name of the other pool it plays now. */
	otherPool: string | undefined;
	checked: boolean;
	canEdit: boolean;
	onCheck: (on: boolean) => void;
}) {
	const id = useId();
	const state = serverState(server, pool);
	return (
		<li className="flex items-start gap-3 py-2.5">
			<Checkbox
				checked={checked}
				className="mt-0.5"
				disabled={!canEdit}
				id={id}
				onCheckedChange={onCheck}
			/>
			<div className="min-w-0 flex-1 space-y-1">
				<label className="block break-all font-medium text-sm" htmlFor={id}>
					{server.address}{" "}
					<span className="font-normal text-muted-foreground">
						{server.region}
						{server.enabled ? "" : ", switched off"}
					</span>
				</label>
				{server.poolId === pool.id ? (
					<p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-xs">
						<StatusPill tone={state.tone}>{state.label}</StatusPill>
						{server.readAt ? (
							<span>
								Read <RelativeTime date={server.readAt} />
							</span>
						) : null}
					</p>
				) : (
					<p className="text-muted-foreground text-xs">
						{otherPool ? `Plays ${otherPool}` : "Plays its own rotation file"}
					</p>
				)}
			</div>
		</li>
	);
}

/** Which servers play this pool. Saved on its own, apart from the maps. */
export function PoolServersPanel({
	canEdit,
	list,
	pool,
}: {
	canEdit: boolean;
	list: MapPoolList;
	pool: MapPool;
}) {
	const keep = useKeepPool();
	/** What was ticked or cleared here and is not saved yet. */
	const [ticked, setTicked] = useState<Record<string, boolean>>({});
	const names = new Map(list.items.map((item) => [item.id, item.name]));
	const { servers } = list;
	const isOn = (server: PoolServer) =>
		ticked[server.id] ?? server.poolId === pool.id;
	const turnedOn = servers.filter((s) => isOn(s) && s.poolId !== pool.id);
	const turnedOff = servers.filter((s) => !isOn(s) && s.poolId === pool.id);
	const assign = useMutation({
		mutationFn: () =>
			api.put<MapPool>(`${POOLS_API}/${pool.id}/servers`, {
				serverIds: servers.filter(isOn).map((server) => server.id),
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not save the servers")),
		onSuccess: async (saved) => {
			await keep(saved);
			setTicked({});
			toast.success("Servers saved");
		},
	});
	return (
		<Panel aria-label="Servers">
			<PanelTitle
				hint="A server without a pool keeps its own rotation file."
				title="Servers"
			/>
			{servers.length > 0 ? (
				<ul className="mt-2">
					{servers.map((server) => (
						<ServerRow
							canEdit={canEdit && !assign.isPending}
							checked={isOn(server)}
							key={server.id}
							onCheck={(on) =>
								setTicked((old) => ({ ...old, [server.id]: on }))
							}
							otherPool={server.poolId ? names.get(server.poolId) : undefined}
							pool={pool}
							server={server}
						/>
					))}
				</ul>
			) : (
				<p className="mt-3 text-muted-foreground text-sm">
					No game servers are registered.
				</p>
			)}
			{canEdit && servers.length > 0 ? (
				<ConfirmButton
					className="mt-3"
					confirmLabel="Save servers"
					description={assignText(turnedOn.length, turnedOff.length)}
					disabled={
						turnedOn.length + turnedOff.length === 0 || assign.isPending
					}
					onConfirm={() => assign.mutate()}
					size="default"
					title={`Change the servers of ${pool.name}?`}
					variant="secondary"
				>
					{assign.isPending ? <Spinner /> : null}
					Save servers
				</ConfirmButton>
			) : null}
		</Panel>
	);
}
