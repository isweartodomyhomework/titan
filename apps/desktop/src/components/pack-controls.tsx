// What a content pack can do, for its card and its own page: the install,
// verify, repair and uninstall commands, the right-click menu with the same
// rows, the uninstall question and the pack's state right now.
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import type { MouseEvent } from "react";
import { useState } from "react";
import { toast } from "sonner";

import { packMenuItems } from "../lib/element-menus";
import { movedNote } from "../lib/moved-packs";
import { packState } from "../lib/pack-look";
import { canFetchPack, isPicturesPack } from "../lib/pack-target";
import {
	clearContentProgress,
	isActivePhase,
	keys,
	useCommand,
} from "../lib/queries";
import { errorCode } from "../lib/tauri";
import type { PackView, ProgressEvent } from "../lib/types";
import { ConfirmAction } from "./confirm-action";
import { useInstalls } from "./install-provider";

/** A pack the backend reports busy or whose last progress event is running. */
export const isPackRunning = (pack: PackView, progress?: ProgressEvent) =>
	pack.busy || isActivePhase(progress?.phase);

/** Opens an element's right-click menu under the button that was pressed. */
export function openMenuFrom(event: MouseEvent<HTMLElement>) {
	const rect = event.currentTarget.getBoundingClientRect();
	event.currentTarget.dispatchEvent(
		new window.MouseEvent("contextmenu", {
			bubbles: true,
			cancelable: true,
			clientX: rect.left,
			clientY: rect.bottom + 4,
		})
	);
}

export function usePackControls(
	pack: PackView,
	progress: ProgressEvent | undefined,
	tf2Found: boolean
) {
	const { key, name } = pack;
	const queue = useInstalls();
	const invalidate = [keys.content, keys.custom];
	// A failed command must never leave the pack locked on stale progress
	// (BUSY means another operation on this pack owns the progress).
	const unlock = (error: unknown) => {
		if (errorCode(error) !== "BUSY") {
			clearContentProgress(key);
		}
	};
	const install = useCommand("install_content_pack", invalidate, {
		error: unlock,
		success: (r) =>
			r.upToDate
				? `${name} is already up to date`
				: [`${name} is installed.`, movedNote(r.moved)]
						.filter(Boolean)
						.join(" "),
	});
	const verify = useCommand("verify_content_pack", [], {
		error: unlock,
		success: (r) => (r.ok ? `${name}: all ${r.checked} files verified` : null),
	});
	const uninstall = useCommand("uninstall_content_pack", invalidate, {
		success: () => `${name} uninstalled`,
	});
	const cancel = useCommand("cancel_content_operation", [keys.content], {
		success: (cancelled) => {
			// Nothing was running (stale progress): unlock the pack.
			if (!cancelled) {
				clearContentProgress(key);
			}
			return null;
		},
	});
	const openCustom = useCommand("open_custom_folder");
	const openPictures = useCommand("open_pictures_folder");
	// Asked from the menu and from the pack's page.
	const [confirming, setConfirming] = useState(false);

	const running =
		isPackRunning(pack, progress) || install.isPending || verify.isPending;
	const queued = !running && queue.queued.includes(key);
	const on = {
		cancel: () => {
			queue.drop([key]);
			if (!queued) {
				cancel.mutate({ key });
			}
		},
		install: () => install.mutate({ key }),
		openFolder: () =>
			isPicturesPack(pack)
				? openPictures.mutate({ key })
				: openCustom.mutate({
						enabled: pack.status !== "disabled",
						name: `titan-${key}`,
					}),
		repair: () => install.mutate({ key, mode: "repair" }),
		uninstall: () => setConfirming(true),
		verify: () =>
			verify.mutate(
				{ key },
				{
					onSuccess: (r) => {
						if (!r.ok) {
							toast.warning(
								`${name}: ${r.missing.length} missing, ${r.corrupted.length} corrupted. Run Repair.`
							);
						}
					},
				}
			),
	};

	return {
		canFetch: canFetchPack(pack, tf2Found),
		dialog: (
			<UninstallDialog
				onConfirm={() => uninstall.mutate({ key })}
				onOpenChange={setConfirming}
				open={confirming}
				pack={pack}
			/>
		),
		menu: () =>
			packMenuItems(pack, on, { running: running || queued, tf2Found }),
		on,
		state: packState(pack, { progress, queued, running }),
	};
}

export type PackControls = ReturnType<typeof usePackControls>;

function UninstallDialog({
	onConfirm,
	onOpenChange,
	open,
	pack,
}: {
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	pack: PackView;
}) {
	return (
		<AlertDialog onOpenChange={onOpenChange} open={open}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Uninstall {pack.name}?</AlertDialogTitle>
					<AlertDialogDescription>
						{isPicturesPack(pack)
							? `Removes the pack's pictures from ${pack.folder ?? "your Pictures folder"}. Pictures you added there stay.`
							: `Removes tf/custom/titan-${pack.key}. You'll download it again when joining a Titan server.`}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Keep</AlertDialogCancel>
					<ConfirmAction onClick={onConfirm} variant="destructive">
						Uninstall
					</ConfirmAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
