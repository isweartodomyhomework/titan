"use client";

import { MEDIA_UPLOAD_ACCEPT } from "@hype/contracts/media-uploads";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Spinner } from "@hype/ui/components/spinner";
import { CameraIcon, ImagesIcon, type LucideIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";

/** One way to a picture: a row of the drawer with its own file input. */
function SourceRow({
	icon: Icon,
	label,
	camera,
	multiple,
	pending,
	onFiles,
}: {
	icon: LucideIcon;
	label: string;
	/** Opens the back camera instead of the photo library. */
	camera?: boolean;
	multiple?: boolean;
	pending: boolean;
	onFiles: (files: File[]) => void;
}) {
	const input = useRef<HTMLInputElement>(null);
	const text = pending ? "Uploading" : label;
	return (
		<>
			<button
				aria-busy={pending || undefined}
				className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] outline-none focus-visible:bg-accent active:bg-accent disabled:opacity-60"
				disabled={pending}
				onClick={() => input.current?.click()}
				type="button"
			>
				{pending ? (
					<Spinner className="size-5" />
				) : (
					<Icon aria-hidden="true" className="size-5 text-muted-foreground" />
				)}
				{text}
			</button>
			<input
				// These types, not "image/*": an iPhone then hands over a JPG of a
				// HEIC photo.
				accept={MEDIA_UPLOAD_ACCEPT}
				aria-label={label}
				capture={camera ? "environment" : undefined}
				className="hidden"
				multiple={multiple}
				onChange={(event) => {
					const files = Array.from(event.target.files ?? []);
					// The same file can be picked again after a refusal.
					event.target.value = "";
					if (files.length > 0) {
						onFiles(files);
					}
				}}
				ref={input}
				tabIndex={-1}
				type="file"
			/>
		</>
	);
}

/** The photo library and the camera, as rows. */
export function PictureSources({
	multiple,
	pending = false,
	onFiles,
}: {
	multiple?: boolean;
	pending?: boolean;
	onFiles: (files: File[]) => void;
}) {
	return (
		<>
			<SourceRow
				icon={ImagesIcon}
				label="Photo library"
				multiple={multiple}
				onFiles={onFiles}
				pending={pending}
			/>
			{pending ? null : (
				<SourceRow
					camera
					icon={CameraIcon}
					label="Take a photo"
					onFiles={onFiles}
					pending={false}
				/>
			)}
		</>
	);
}

/** The picture tool's drawer on a phone. */
export function PictureDrawer({
	open,
	onOpenChange,
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
}) {
	return (
		<BottomSheet
			className="max-h-fit"
			onOpenChange={onOpenChange}
			open={open}
			title="Add a picture"
		>
			<SheetBody className="flex-auto space-y-1 px-2 pt-2 pb-4">
				{children}
			</SheetBody>
		</BottomSheet>
	);
}
