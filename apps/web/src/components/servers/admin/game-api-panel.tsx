"use client";

import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/lib/api-client";

import { ANY, AnySelect } from "./game-api/any-select";
import { EventsCard } from "./game-api/events-card";
import { SyncCard } from "./game-api/sync-card";
import type { RegistryServer } from "./game-api/types";

// Staff view of the game API v1 (`/api/game/v1/admin/*`, docs/game/ARCHITECTURE.md §8).

/**
 * Pick a server (or all): its sync status, then the event audit.
 * `initialServerId` (the page's `?server=`) preselects one server; picking
 * another updates `?server=`, so a reload and Back/Forward keep it.
 */
export function GameApiPanel({
	initialServerId = null,
}: {
	initialServerId?: string | null;
}) {
	const servers = useQuery({
		queryFn: () =>
			api.get<{ items: RegistryServer[] }>("/api/servers/admin/registry"),
		queryKey: ["servers", "admin", "registry"],
	});
	const router = useRouter();
	const pathname = usePathname();
	const [serverId, setServerId] = useState<string>(initialServerId ?? ANY);
	const pick = (id: string) => {
		setServerId(id);
		const href =
			id === ANY ? pathname : `${pathname}?server=${encodeURIComponent(id)}`;
		router.replace(href as Route, { scroll: false });
	};
	const selected = serverId === ANY ? null : serverId;
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<span className="text-muted-foreground text-sm">Server</span>
				<AnySelect
					anyLabel="All servers"
					className="w-72"
					label="Server"
					onChange={pick}
					options={(servers.data?.items ?? []).map((s) => ({
						label: s.label || s.address,
						value: s.id,
					}))}
					value={serverId}
				/>
				{servers.error ? (
					<Button onClick={() => servers.refetch()} size="sm" variant="ghost">
						Couldn't load servers, retry
					</Button>
				) : null}
			</div>
			{selected ? <SyncCard serverId={selected} /> : null}
			<EventsCard serverId={selected} />
		</div>
	);
}
