"use client";

import {
	type ServerTemplate,
	type ServerTemplateVersion,
	TEMPLATE_VERSIONS_KEPT,
} from "@hype/contracts/staff-server-templates";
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
	TEMPLATES_API,
	templateVersionsQuery,
	useKeepTemplate,
} from "./template-queries";

/** Versions shown before "Show all". */
const FIRST = 5;

function VersionRow({
	version,
	current,
	blocked,
	canEdit,
	onRestore,
}: {
	version: ServerTemplateVersion;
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
					<p className="font-medium tabular-nums">r{version.revision}</p>
					<p className="break-words text-muted-foreground">{version.change}</p>
				</div>
				{current ? <StatusPill tone="good">Current</StatusPill> : null}
				{canEdit && !current ? (
					<ConfirmButton
						confirmLabel="Go back"
						description={`The content of ${name} is saved as a new version, and its servers get it at their next map change. The versions after it stay in this list.`}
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

/** The saved versions of a template, newest first, with a way back to each. */
export function TemplateVersionsPanel({
	blocked,
	canEdit,
	onRestored,
	template,
}: {
	/** There are unsaved changes: going back would drop them without a word. */
	blocked: boolean;
	canEdit: boolean;
	onRestored: (template: ServerTemplate) => void;
	template: ServerTemplate;
}) {
	const keep = useKeepTemplate();
	const [all, setAll] = useState(false);
	const versions = useQuery(templateVersionsQuery(template.id));
	const restore = useMutation({
		mutationFn: (version: number) =>
			api.post<ServerTemplate>(`${TEMPLATES_API}/${template.id}/restore`, {
				revision: template.revision,
				version,
			}),
		onError: (error) =>
			toast.error(errorMessage(error, "Could not go back to that version")),
		onSuccess: (saved, version) => {
			onRestored(saved);
			keep(saved);
			toast.success(`Back to version ${version}, saved as r${saved.revision}`);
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
						: `The last ${TEMPLATE_VERSIONS_KEPT} saves are kept.`
				}
				title="Versions"
			/>
			<ul className="mt-1">
				{items.slice(0, all ? items.length : FIRST).map((version) => (
					<VersionRow
						blocked={blocked || restore.isPending}
						canEdit={canEdit}
						current={version.revision === template.revision}
						key={version.revision}
						onRestore={() => restore.mutate(version.revision)}
						version={version}
					/>
				))}
			</ul>
			{items.length > FIRST && !all ? (
				<Button onClick={() => setAll(true)} size="sm" variant="outline">
					Show all {items.length}
				</Button>
			) : null}
		</Panel>
	);
}
