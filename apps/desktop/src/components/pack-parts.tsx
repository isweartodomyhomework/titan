// Pieces of a pack card (pack-row.tsx): status badge, figures, progress and
// the action buttons, shared by the card and its details dialog.
import { Button } from "@hype/ui/components/button";
import { packTeam } from "@hype/ui/components/pack-icon";
import { Progress } from "@hype/ui/components/progress";
import {
	DownloadIcon,
	FolderOpenIcon,
	RefreshCwIcon,
	ShieldCheckIcon,
	Trash2Icon,
	WrenchIcon,
	XIcon,
} from "lucide-react";

import { formatBytes, formatNumber, timeAgo } from "../lib/format";
import { isPicturesPack, savedToNote } from "../lib/pack-target";
import type { PackStatus, PackView, ProgressEvent } from "../lib/types";

const STATUS: Record<PackStatus, { className: string; label: string }> = {
	disabled: { className: "bg-muted text-muted-foreground", label: "Disabled" },
	installed: { className: "bg-success/15 text-success", label: "Up to date" },
	not_installed: {
		className: "bg-muted text-muted-foreground",
		label: "Not installed",
	},
	outdated: {
		className: "bg-brand text-brand-foreground",
		label: "Update available",
	},
	removed: {
		className: "bg-destructive/15 text-destructive",
		label: "No longer offered",
	},
};

export function StatusBadge({ status }: { status: PackStatus }) {
	const { className, label } = STATUS[status];
	return (
		<span
			className={`shrink-0 rounded-full px-2.5 py-0.5 font-semibold text-xs ${className}`}
		>
			{label}
		</span>
	);
}

/** Progress bars fill in the pack's team colour, or the brand colour for others. */
const LAUNCHER_TEAMS = new Set(["blu", "grn", "red", "ylw", "ink"]);
export const packFill = (key: string) => {
	const team = packTeam(key);
	return LAUNCHER_TEAMS.has(team) ? `var(--ln-${team})` : "var(--brand)";
};

const PHASE_LABEL: Record<ProgressEvent["phase"], string> = {
	cancelled: "Cancelled",
	done: "Done",
	downloading: "Downloading",
	failed: "Failed",
	fetching: "Fetching manifest",
	installing: "Installing",
	planning: "Comparing files",
	staging: "Reusing unchanged files",
	verifying: "Verifying",
};

export function ProgressRow({
	event,
	name,
}: {
	event: ProgressEvent;
	name: string;
}) {
	const percent =
		event.bytesTotal > 0 ? (event.bytesDone / event.bytesTotal) * 100 : null;
	return (
		<div className="space-y-1.5">
			<div className="flex justify-between gap-3 font-mono text-muted-foreground text-xs tabular-nums">
				<span>
					{PHASE_LABEL[event.phase]}
					{event.filesTotal > 0
						? ` · ${event.filesDone}/${event.filesTotal} files`
						: ""}
				</span>
				<span>
					{event.bytesTotal > 0
						? `${formatBytes(event.bytesDone)} / ${formatBytes(event.bytesTotal)}`
						: ""}
					{event.bytesPerSec > 0 && event.phase === "downloading"
						? ` · ${formatBytes(event.bytesPerSec)}/s`
						: ""}
				</span>
			</div>
			<Progress
				aria-label={`${name}: ${PHASE_LABEL[event.phase]}`}
				value={percent}
			/>
		</div>
	);
}

/** Progress, or the failure message, while a pack runs or after it failed. */
export function LiveStatus({
	name,
	progress,
}: {
	name: string;
	progress: ProgressEvent;
}) {
	return progress.phase === "failed" ? (
		<p className="text-destructive text-sm">{progress.message}</p>
	) : (
		<ProgressRow event={progress} name={name} />
	);
}

export interface PackHandlers {
	cancel: () => void;
	install: () => void;
	openFolder: () => void;
	repair: () => void;
	uninstall: () => void;
	verify: () => void;
}

/**
 * Cancel while running; else verify, repair, uninstall and install/update,
 * and Open folder for an installed Pictures pack.
 */
export function PackActions({
	canFetch,
	on,
	pack,
	running,
}: {
	canFetch: boolean;
	on: PackHandlers;
	pack: PackView;
	running: boolean;
}) {
	if (running) {
		return (
			<Button onClick={on.cancel} variant="outline">
				<XIcon data-icon="inline-start" />
				Cancel
			</Button>
		);
	}
	const outdated = pack.status === "outdated";
	const offered =
		pack.remote !== null &&
		pack.status !== "installed" &&
		pack.status !== "disabled";
	return (
		<>
			{pack.local && isPicturesPack(pack) ? (
				<Button onClick={on.openFolder} variant="outline">
					<FolderOpenIcon data-icon="inline-start" />
					Open folder
				</Button>
			) : null}
			{pack.local ? (
				<>
					<Button
						aria-label="Verify files"
						disabled={!canFetch}
						onClick={on.verify}
						size="icon"
						title="Verify"
						variant="ghost"
					>
						<ShieldCheckIcon />
					</Button>
					<Button
						aria-label="Repair"
						disabled={!canFetch}
						onClick={on.repair}
						size="icon"
						title="Repair"
						variant="ghost"
					>
						<WrenchIcon />
					</Button>
					<Button
						aria-label="Uninstall"
						onClick={on.uninstall}
						size="icon"
						title="Uninstall"
						variant="ghost"
					>
						<Trash2Icon />
					</Button>
				</>
			) : null}
			{offered ? (
				<Button
					className="rounded-full"
					disabled={!canFetch}
					onClick={on.install}
				>
					{outdated ? (
						<RefreshCwIcon data-icon="inline-start" />
					) : (
						<DownloadIcon data-icon="inline-start" />
					)}
					{outdated ? "Update" : "Install"}
				</Button>
			) : null}
		</>
	);
}

/** Figures, and where a Pictures pack's files are saved. */
export function PackMeta({ pack }: { pack: PackView }) {
	return (
		<>
			<PackFigures pack={pack} />
			{isPicturesPack(pack) && pack.folder ? (
				<p className="mt-1.5 break-words text-muted-foreground text-xs">
					{savedToNote(pack.folder)}
				</p>
			) : null}
		</>
	);
}

function PackFigures({ pack }: { pack: PackView }) {
	const { local, remote } = pack;
	return (
		<dl className="mt-2.5 flex flex-wrap gap-x-6 gap-y-1 font-mono text-muted-foreground text-xs tabular-nums">
			{remote ? (
				<div>
					<dt className="inline">latest </dt>
					<dd className="inline text-foreground">{remote.version}</dd>
				</div>
			) : null}
			{local ? (
				<div>
					<dt className="inline">installed </dt>
					<dd className="inline text-foreground">{local.version}</dd>
				</div>
			) : null}
			<div>
				<dt className="sr-only">size </dt>
				<dd className="inline">
					{formatBytes(remote?.totalSize ?? local?.size ?? 0)} ·{" "}
					{formatNumber(remote?.fileCount ?? local?.fileCount ?? 0)} files
				</dd>
			</div>
			{local ? (
				<div>
					<dt className="inline">updated </dt>
					<dd className="inline">{timeAgo(local.installedAt)}</dd>
				</div>
			) : null}
		</dl>
	);
}
