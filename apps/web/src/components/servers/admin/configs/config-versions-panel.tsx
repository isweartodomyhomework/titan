"use client";

import {
	CONFIG_VERSIONS_KEPT,
	type ServerConfig,
	type ServerConfigVersion,
} from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Undo2Icon } from "lucide-react";
import { useState } from "react";

import { StaffTime } from "@/components/admin/kit/staff-time";
import { StatusPill } from "@/components/admin/kit/status-pill";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { ConfirmButton } from "@/components/core/confirm-button";
import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import {
	CONFIGS_API,
	configVersionsQuery,
	useKeepConfig,
} from "./config-queries";

/** Versions shown before "Show all". */
const FIRST = 5;

function VersionRow({
	version,
	current,
	blocked,
	canEdit,
	onRestore,
}: {
	version: ServerConfigVersion;
	current: boolean;
	blocked: boolean;
	canEdit: boolean;
	onRestore: () => void;
}) {
	const name = `version ${version.revision}`;
	return (
		<li className="space-y-1 py-3">
			<div className="flex items-start justify-between gap-3">
				<div className="min-w-0 text-sm">
					<p className="font-medium tabular-nums">Version {version.revision}</p>
					<p className="break-words text-muted-foreground">{version.change}</p>
				</div>
				{current ? <StatusPill tone="good">Current</StatusPill> : null}
				{canEdit && !current ? (
					<ConfirmButton
						confirmLabel="Go back"
						description={`The plugins and settings of ${name} are saved as a new version. The versions after it stay in this list.`}
						disabled={blocked}
						label={`Go back to ${name}`}
						onConfirm={onRestore}
						title={`Go back to ${name}?`}
					>
						<Undo2Icon />
						Go back
					</ConfirmButton>
				) : null}
			</div>
			<StaffTime
				className="text-muted-foreground text-xs"
				date={version.createdAt}
				empty="No date"
			/>
		</li>
	);
}

/** The saved versions of a config, newest first, with a way back to each. */
export function ConfigVersionsPanel({
	blocked,
	canEdit,
	onRestored,
	config,
}: {
	/** There are unsaved changes: going back would drop them without a word. */
	blocked: boolean;
	canEdit: boolean;
	onRestored: (config: ServerConfig) => void;
	config: ServerConfig;
}) {
	const keep = useKeepConfig();
	const [all, setAll] = useState(false);
	const versions = useQuery(configVersionsQuery(config.key));
	const restore = useMutation({
		mutationFn: (version: number) =>
			api.post<ServerConfig>(`${CONFIGS_API}/${config.key}/restore`, {
				revision: config.revision,
				version,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not go back to that version")),
		onSuccess: (saved, version) => {
			onRestored(saved);
			keep(saved);
			toast.success(`Back to version ${version}`);
		},
	});
	if (!versions.data) {
		return versions.error ? (
			<LoadError
				error={versions.error}
				onRetry={() => versions.refetch()}
				title="Could not load the versions"
			/>
		) : (
			<SkeletonRows className="h-20 rounded-xl" count={3} />
		);
	}
	const { items } = versions.data;
	return (
		<Panel aria-label="Versions">
			<PanelTitle
				hint={
					blocked && canEdit
						? "Save or discard your changes before you go back."
						: `The last ${CONFIG_VERSIONS_KEPT} saves are kept.`
				}
				title="Versions"
			/>
			{items.length > 0 ? (
				<ul className="mt-1">
					{items.slice(0, all ? items.length : FIRST).map((version) => (
						<VersionRow
							blocked={blocked || restore.isPending}
							canEdit={canEdit}
							current={version.revision === config.revision}
							key={version.revision}
							onRestore={() => restore.mutate(version.revision)}
							version={version}
						/>
					))}
				</ul>
			) : (
				<p className="mt-3 text-muted-foreground text-sm">
					Not saved yet. Each save is kept here.
				</p>
			)}
			{items.length > FIRST && !all ? (
				<Button onClick={() => setAll(true)} size="sm" variant="outline">
					Show all {items.length}
				</Button>
			) : null}
		</Panel>
	);
}
