"use client";

import {
	isMvmMap,
	type MapPoolCatalog,
	missionsOf,
	type PoolMap,
} from "@hype/contracts/staff-map-pools";
import { Button } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import { useRef, useState } from "react";

import { SearchField } from "@/components/admin/kit/controls";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { useRowDrag } from "@/hooks/use-row-drag";
import { countLabel } from "@/lib/format";

import { useDialogTarget } from "../staff-list-parts";
import { AddMapsDialog } from "./add-maps-dialog";
import { MoveMapDialog } from "./move-map-dialog";
import { addMaps, moveMap, removeMap, switchMissions } from "./pool-draft";
import { PoolMapRow } from "./pool-map-row";
import type { PoolDraftState } from "./use-pool-draft";

/** A short list needs no search box. */
const SEARCH_FROM = 8;

/** The maps of a pool in play order. Every change waits for Save. */
export function PoolMapsPanel({
	canEdit,
	catalog,
	edit,
}: {
	canEdit: boolean;
	catalog: MapPoolCatalog;
	edit: PoolDraftState;
}) {
	const { maps } = edit.draft;
	const list = useRef<HTMLUListElement>(null);
	const [search, setSearch] = useState("");
	/** Read out after a change: the list moves in silence otherwise. */
	const [said, setSaid] = useState("");
	const adding = useDialogTarget<true>();
	const moving = useDialogTarget<string>();
	const ids = maps.map((entry) => entry.map);
	const searchable = maps.length >= SEARCH_FROM;
	const query = searchable ? search.trim().toLowerCase() : "";

	const setMaps = (next: PoolMap[]) => edit.setDraft({ maps: next });
	const move = (map: string, to: number) => {
		const from = ids.indexOf(map);
		if (from < 0 || to === from || to < 0 || to >= ids.length) {
			return;
		}
		setMaps(moveMap(maps, from, to));
		setSaid(`${map}, ${to + 1} of ${ids.length}`);
	};
	const { drag, start } = useRowDrag(list, ids, move);
	const rows = maps
		.map((entry, index) => ({ entry, index }))
		.filter(({ entry }) => entry.map.toLowerCase().includes(query));

	return (
		<Panel aria-label="Maps" className="min-w-0 space-y-3">
			<PanelTitle
				actions={
					canEdit ? (
						<Button onClick={() => adding.show(true)}>
							<PlusIcon data-icon="inline-start" />
							Add maps
						</Button>
					) : null
				}
				hint={
					canEdit
						? "In play order. Drag a map, or press its number to move it."
						: "In play order."
				}
				title={countLabel(maps.length, "map")}
			/>
			{maps.some(({ map }) => isMvmMap(map)) ? (
				<p className="rounded-lg bg-warning/10 px-3 py-2 text-sm">
					Mission switches are saved here, but the game does not use them yet:
					servers still play every mission of a map.
				</p>
			) : null}
			{searchable ? (
				<SearchField
					label="Find a map in this pool"
					onChange={setSearch}
					placeholder="Find a map in this pool"
					value={search}
				/>
			) : null}
			{rows.length > 0 ? (
				<div
					className="-mx-2 max-h-[60dvh] overflow-y-auto overscroll-contain md:max-h-[44rem]"
					data-row-scroll=""
				>
					<ul aria-label="Maps in play order" className="relative" ref={list}>
						{rows.map(({ entry, index }) => (
							<PoolMapRow
								canDrag={canEdit && query === ""}
								canEdit={canEdit}
								drag={drag?.id === entry.map ? drag : null}
								entry={entry}
								key={entry.map}
								missions={missionsOf(catalog, entry.map)}
								onGrab={start(entry.map)}
								onPlace={() => moving.show(entry.map)}
								onRemove={() => {
									setMaps(removeMap(maps, entry.map));
									setSaid(`${entry.map} removed`);
								}}
								onStep={(by) => move(entry.map, index + by)}
								onSwitch={(missions, on) =>
									setMaps(switchMissions(maps, entry.map, missions, on))
								}
								place={index + 1}
							/>
						))}
						{drag && drag.line !== null ? (
							<li
								aria-hidden="true"
								className="pointer-events-none absolute inset-x-2 z-20 h-0.5 -translate-y-1/2 rounded-full bg-brand"
								style={{ top: drag.line }}
							/>
						) : null}
					</ul>
				</div>
			) : (
				<p className="py-8 text-center text-muted-foreground text-sm">
					{maps.length > 0
						? `No map in this pool has "${search.trim()}" in its name.`
						: "No maps yet. A server keeps its own rotation file while its pool is empty."}
				</p>
			)}
			<p className="sr-only" role="status">
				{said}
			</p>
			<AddMapsDialog
				catalog={catalog}
				key={`add-${adding.id}`}
				maps={maps}
				onAdd={(names) => setMaps(addMaps(maps, names))}
				onOpenChange={adding.setOpen}
				open={adding.open}
			/>
			{moving.target ? (
				<MoveMapDialog
					key={`move-${moving.id}`}
					map={moving.target}
					onMove={(place) => move(moving.target ?? "", place - 1)}
					onOpenChange={moving.setOpen}
					open={moving.open}
					place={ids.indexOf(moving.target) + 1}
					total={ids.length}
				/>
			) : null}
		</Panel>
	);
}
