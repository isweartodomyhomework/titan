"use client";

import { packKey } from "@hype/contracts/staff-server-configs";
import {
	type ServerTemplateList,
	TEMPLATE_DESCRIPTION_MAX,
	TEMPLATE_NAME_MAX,
	type TemplatePack,
} from "@hype/contracts/staff-server-templates";
import { Checkbox } from "@hype/ui/components/checkbox";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@hype/ui/components/select";
import { Textarea } from "@hype/ui/components/textarea";
import Link from "next/link";
import { useId } from "react";

import { Panel, PanelTitle } from "@/components/admin/kit/surface";

import { configHref } from "../configs/config-queries";
import { poolHref } from "../map-pools/pool-queries";
import { togglePack } from "./template-draft";
import type { TemplateDraftState } from "./use-template-draft";

/** The value of "No pool" in the select: pool ids are never this. */
const NO_POOL = "none";
const LINK =
	"text-foreground underline-offset-4 hover:underline focus-visible:underline";

function PackRow({
	pack,
	checked,
	canEdit,
	onCheck,
}: {
	pack: TemplatePack;
	checked: boolean;
	canEdit: boolean;
	onCheck: (on: boolean) => void;
}) {
	const id = useId();
	return (
		<li className="flex items-start gap-3 py-2">
			<Checkbox
				checked={checked}
				className="mt-0.5"
				disabled={!canEdit}
				id={id}
				onCheckedChange={onCheck}
			/>
			<div className="min-w-0 flex-1 space-y-0.5">
				<label className="block text-sm" htmlFor={id}>
					{pack.name}
				</label>
				<p className="break-words text-muted-foreground text-xs">
					{pack.matches.length > 0
						? `For ${pack.matches.join(", ")}`
						: "For no maps yet"}
					{" · "}
					<Link className={LINK} href={configHref(packKey(pack.id))}>
						Open pack
					</Link>
				</p>
			</div>
		</li>
	);
}

/** Name, note, map pool and mode packs of a template. */
export function TemplateDetailsPanel({
	edit,
	list,
	canEdit,
}: {
	edit: TemplateDraftState;
	list: ServerTemplateList;
	canEdit: boolean;
}) {
	const { draft } = edit;
	const pools = new Map(list.pools.map((pool) => [pool.id, pool.name]));
	const poolValue = draft.poolId ?? NO_POOL;
	return (
		<Panel aria-label="Details" className="space-y-4">
			<PanelTitle title="Details" />
			<Field>
				<FieldLabel htmlFor="template-name">Name</FieldLabel>
				<Input
					autoComplete="off"
					id="template-name"
					maxLength={TEMPLATE_NAME_MAX}
					onChange={(e) => edit.setDraft({ name: e.target.value })}
					readOnly={!canEdit}
					value={draft.name}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor="template-description">Note for staff</FieldLabel>
				<Textarea
					id="template-description"
					maxLength={TEMPLATE_DESCRIPTION_MAX}
					onChange={(e) => edit.setDraft({ description: e.target.value })}
					placeholder={canEdit ? "What this template is for" : ""}
					readOnly={!canEdit}
					rows={2}
					value={draft.description}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor="template-pool">Map pool</FieldLabel>
				<Select
					disabled={!canEdit}
					onValueChange={(value) =>
						edit.setDraft({
							poolId: !value || value === NO_POOL ? null : String(value),
						})
					}
					value={poolValue}
				>
					<SelectTrigger
						aria-label="Map pool"
						className="w-full"
						id="template-pool"
					>
						<SelectValue>
							{(id: string) =>
								id === NO_POOL
									? "No pool: each server keeps its own"
									: (pools.get(id) ?? "A deleted pool")
							}
						</SelectValue>
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={NO_POOL}>
							No pool: each server keeps its own
						</SelectItem>
						{list.pools.map((pool) => (
							<SelectItem key={pool.id} value={pool.id}>
								{pool.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				{draft.poolId && pools.has(draft.poolId) ? (
					<p className="text-muted-foreground text-sm">
						Its maps and missions:{" "}
						<Link className={LINK} href={poolHref(draft.poolId)}>
							{pools.get(draft.poolId)}
						</Link>
					</p>
				) : null}
			</Field>
			<div className="space-y-1">
				<h3 className="font-medium text-sm">Mode packs</h3>
				<p className="text-muted-foreground text-sm">
					On a server of this template, these replace the packs the server has
					itself. Two packs cannot be for the same map.
				</p>
				{list.packs.length > 0 ? (
					<ul>
						{list.packs.map((pack) => (
							<PackRow
								canEdit={canEdit}
								checked={draft.packIds.includes(pack.id)}
								key={pack.id}
								onCheck={(on) =>
									edit.setDraft({
										packIds: togglePack(draft, pack.id, on).packIds,
									})
								}
								pack={pack}
							/>
						))}
					</ul>
				) : (
					<p className="text-muted-foreground text-sm">
						No mode packs yet. Make them under Packs and configs.
					</p>
				)}
			</div>
		</Panel>
	);
}
