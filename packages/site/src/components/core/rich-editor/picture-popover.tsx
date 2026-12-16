"use client";

import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from "@hype/ui/components/popover";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactElement, type ReactNode, useState } from "react";

import { PictureUploadButton } from "@/components/core/picture-upload-button";
import { usePictureUpload } from "@/hooks/use-picture-upload";
import { mediaUploadStatusQuery } from "@/lib/media-upload";

import { AddressForm } from "./url-popover";

/** What the picture tool offers; mounted only while its popover is open. */
function PictureTool({ onPick }: { onPick: (url: string) => void }) {
	const upload = usePictureUpload(({ url }) => onPick(url));
	return (
		<>
			{upload.enabled ? (
				<PictureUploadButton
					autoFocus
					className="w-full"
					label="Upload a picture"
					onFile={upload.send}
					pending={upload.pending}
					size="sm"
					variant="secondary"
				/>
			) : null}
			{upload.error ? (
				<p className="text-destructive text-xs" role="alert">
					{upload.error}
				</p>
			) : null}
			<AddressForm
				action="Add image"
				// With uploads on, the upload button comes first.
				autoFocus={!upload.enabled}
				label="Image address"
				onPick={onPick}
				placeholder={upload.enabled ? "or a link, https://" : undefined}
			/>
		</>
	);
}

/**
 * The picture tool of the composers: upload one, or give its address. Where
 * uploads are not set up it asks for the address alone.
 */
export function PicturePopover({
	trigger,
	children,
	onPick,
	onOpenChange,
}: {
	/** The toolbar button, without its icon. */
	trigger: ReactElement;
	/** The icon. */
	children: ReactNode;
	onPick: (url: string) => void;
	onOpenChange?: (open: boolean) => void;
}) {
	const [open, setOpen] = useState(false);
	const queryClient = useQueryClient();
	// Known before the popover opens, so it does not grow under the finger.
	const warm = () => {
		queryClient.prefetchQuery(mediaUploadStatusQuery);
	};
	const change = (next: boolean) => {
		setOpen(next);
		onOpenChange?.(next);
	};
	return (
		<Popover onOpenChange={change} open={open}>
			<PopoverTrigger onFocus={warm} onPointerEnter={warm} render={trigger}>
				{children}
			</PopoverTrigger>
			<PopoverContent align="start" className="w-72 gap-2 p-2">
				<PictureTool
					onPick={(url) => {
						change(false);
						onPick(url);
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}
