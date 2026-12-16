// One content pack on the Downloads page, as a grid card or a list row: its
// picture, status, versions, the install, verify, repair and uninstall
// actions, its live progress and a details dialog with its screenshots.
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import { PackIcon } from "@hype/ui/components/pack-icon";
import { cn } from "cn";
import type { CSSProperties } from "react";
import { useState } from "react";
import { toast } from "sonner";

import { packMenuItems } from "../lib/element-menus";
import { formatBytes } from "../lib/format";
import { movedNote } from "../lib/moved-packs";
import { canFetchPack, isPicturesPack } from "../lib/pack-target";
import { cardArt } from "../lib/pictures-art";
import {
	clearContentProgress,
	isActivePhase,
	keys,
	useCommand,
} from "../lib/queries";
import { errorCode } from "../lib/tauri";
import type { PackView, ProgressEvent } from "../lib/types";
import type { ViewMode } from "../lib/view-mode";
import { ArtCover, DetailDialog } from "./art-gallery";
import { menuKeys, useContextMenu } from "./context-menu";
import {
	LiveStatus,
	PackActions,
	PackMeta,
	packFill,
	StatusBadge,
} from "./pack-parts";

/** A pack the backend reports busy or whose last progress event is running. */
export const isPackRunning = (pack: PackView, progress?: ProgressEvent) =>
	pack.busy || isActivePhase(progress?.phase);

export function PackRow({
	pack,
	progress,
	tf2Found,
	view = "list",
}: {
	pack: PackView;
	progress?: ProgressEvent;
	tf2Found: boolean;
	view?: ViewMode;
}) {
	const invalidate = [keys.content, keys.custom];
	// A failed command must never leave the row locked on stale progress
	// (BUSY means another operation on this pack owns the progress).
	const unlock = (error: unknown) => {
		if (errorCode(error) !== "BUSY") {
			clearContentProgress(pack.key);
		}
	};
	const install = useCommand("install_content_pack", invalidate, {
		error: unlock,
		success: (r) =>
			r.upToDate
				? `${pack.name} is already up to date`
				: [
						`${pack.name} ${r.version} installed (${formatBytes(r.downloadedBytes)} downloaded, ${r.reusedFiles} files reused).`,
						movedNote(r.moved),
					]
						.filter(Boolean)
						.join(" "),
	});
	const verify = useCommand("verify_content_pack", [], {
		error: unlock,
		success: (r) =>
			r.ok ? `${pack.name}: all ${r.checked} files verified` : null,
	});
	const uninstall = useCommand("uninstall_content_pack", invalidate, {
		success: () => `${pack.name} uninstalled`,
	});
	const cancel = useCommand("cancel_content_operation", [keys.content], {
		success: (cancelled) => {
			// Nothing was running (stale progress): unlock the row.
			if (!cancelled) {
				clearContentProgress(pack.key);
			}
			return null;
		},
	});

	const openCustom = useCommand("open_custom_folder");
	const openPictures = useCommand("open_pictures_folder");
	const pictures = isPicturesPack(pack);
	const openFolder = () =>
		pictures
			? openPictures.mutate({ key: pack.key })
			: openCustom.mutate({
					enabled: pack.status !== "disabled",
					name: `titan-${pack.key}`,
				});
	const menuFor = useContextMenu();
	// Controlled so the right-click menu's Uninstall asks the same question.
	const [confirming, setConfirming] = useState(false);
	const [details, setDetails] = useState(false);

	const running =
		isPackRunning(pack, progress) || install.isPending || verify.isPending;
	const canFetch = canFetchPack(pack, tf2Found);
	const art = cardArt(pack.key);

	const onVerify = () =>
		verify.mutate(
			{ key: pack.key },
			{
				onSuccess: (r) => {
					if (!r.ok) {
						toast.warning(
							`${pack.name}: ${r.missing.length} missing, ${r.corrupted.length} corrupted. Run Repair.`
						);
					}
				},
			}
		);

	const menuItems = () =>
		packMenuItems(
			pack,
			{
				cancel: () => cancel.mutate({ key: pack.key }),
				install: () => install.mutate({ key: pack.key }),
				openFolder,
				uninstall: () => setConfirming(true),
				verify: onVerify,
			},
			{ running, tf2Found }
		);

	const actions = (
		<PackActions
			canFetch={canFetch}
			on={{
				cancel: () => cancel.mutate({ key: pack.key }),
				install: () => install.mutate({ key: pack.key }),
				openFolder,
				repair: () => install.mutate({ key: pack.key, mode: "repair" }),
				uninstall: () => setConfirming(true),
				verify: onVerify,
			}}
			pack={pack}
			running={running}
		/>
	);
	const showLive = running || progress?.phase === "failed";
	const live =
		progress && showLive ? (
			<LiveStatus name={pack.name} progress={progress} />
		) : null;

	const heading = (
		<div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
			<h3 className="font-display font-extrabold text-lg uppercase leading-tight tracking-tight">
				{pack.name}
			</h3>
			<StatusBadge status={pack.status} />
		</div>
	);
	const cover = (
		<ArtCover
			art={art}
			fallback={<PackIcon name={pack.name} pack={pack.key} />}
			name={pack.name}
			onOpen={() => setDetails(true)}
			view={view}
		/>
	);

	return (
		<>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: only adds the right-click menu; every action is also a button in the card */}
			{/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: same */}
			<div
				className={cn(
					"ln-pack rounded-2xl bg-card",
					view === "grid" ? "flex flex-col gap-3 p-3" : "p-4"
				)}
				data-view={view}
				onContextMenu={menuFor(menuItems, pack.name)}
				onKeyDown={menuKeys(menuItems)}
				style={{ "--ln-team-fill": packFill(pack.key) } as CSSProperties}
			>
				{view === "grid" ? (
					<>
						{cover}
						<div className="min-w-0 flex-1 px-1">
							{heading}
							{pack.description ? (
								<p className="mt-1 line-clamp-2 text-muted-foreground text-sm">
									{pack.description}
								</p>
							) : null}
							<PackMeta pack={pack} />
						</div>
						{live ? <div className="px-1">{live}</div> : null}
						<div className="flex flex-wrap justify-end gap-2">{actions}</div>
					</>
				) : (
					<>
						<div className="flex items-start gap-4">
							{cover}
							<div className="min-w-0 flex-1">
								{heading}
								{pack.description ? (
									<p className="mt-1 text-muted-foreground text-sm">
										{pack.description}
									</p>
								) : null}
								<PackMeta pack={pack} />
							</div>
							<div className="flex shrink-0 gap-2">{actions}</div>
						</div>
						{live ? <div className="mt-4 pl-[4.5rem]">{live}</div> : null}
					</>
				)}
			</div>
			<AlertDialog onOpenChange={setConfirming} open={confirming}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Uninstall {pack.name}?</AlertDialogTitle>
						<AlertDialogDescription>
							{pictures
								? `Removes the pack's pictures from ${pack.folder ?? "your Pictures folder"}. Pictures you added there stay.`
								: `Removes tf/custom/titan-${pack.key}. You'll download it again when joining a Titan server.`}
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Keep</AlertDialogCancel>
						<AlertDialogAction
							onClick={() => uninstall.mutate({ key: pack.key })}
							variant="destructive"
						>
							Uninstall
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
			<DetailDialog
				art={art}
				description={pack.description}
				onOpenChange={setDetails}
				open={details}
				title={pack.name}
			>
				<div>
					<StatusBadge status={pack.status} />
					<PackMeta pack={pack} />
				</div>
				{live}
				<div className="flex flex-wrap justify-end gap-2">{actions}</div>
			</DetailDialog>
		</>
	);
}
