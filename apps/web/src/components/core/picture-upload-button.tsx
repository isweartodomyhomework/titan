"use client";

import { MEDIA_UPLOAD_ACCEPT } from "@hype/contracts/media-uploads";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { ImageUpIcon } from "lucide-react";
import { type ComponentProps, useRef } from "react";

import { PICTURE_UPLOAD_NOTE } from "@/lib/media-upload";

/** A button that opens the file picker and hands over the chosen picture. */
export function PictureUploadButton({
	iconOnly,
	label,
	pending,
	onFile,
	...button
}: Omit<
	ComponentProps<typeof Button>,
	"children" | "onClick" | "render" | "type"
> & {
	/** The icon alone; `label` still names the button. */
	iconOnly?: boolean;
	label: string;
	onFile: (file: File | undefined) => void;
	pending: boolean;
}) {
	const input = useRef<HTMLInputElement>(null);
	const text = pending ? "Uploading" : label;
	return (
		<>
			<Button
				size={iconOnly ? "icon" : undefined}
				title={PICTURE_UPLOAD_NOTE}
				variant="outline"
				{...button}
				aria-busy={pending || undefined}
				aria-label={iconOnly ? label : undefined}
				disabled={pending || button.disabled}
				onClick={() => input.current?.click()}
				type="button"
			>
				{pending ? <Spinner /> : <ImageUpIcon aria-hidden />}
				{iconOnly ? null : <span>{text}</span>}
			</Button>
			<input
				accept={MEDIA_UPLOAD_ACCEPT}
				aria-label={label}
				className="hidden"
				onChange={(event) => {
					onFile(event.target.files?.[0]);
					// The same file can be picked again after a refusal.
					event.target.value = "";
				}}
				ref={input}
				tabIndex={-1}
				type="file"
			/>
		</>
	);
}
