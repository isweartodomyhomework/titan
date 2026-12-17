"use client";

import { cn } from "@hype/ui/lib/utils";
import { ImageIcon, RotateCwIcon, XIcon } from "lucide-react";
import { useState } from "react";

import type { PictureAttachments } from "@/hooks/use-picture-attachments";
import type { AttachedPicture } from "@/lib/picture-attachments";

const percent = (picture: AttachedPicture) =>
	Math.round(picture.progress * 100);

/** "Uploading, 40%", for the bar and for screen readers. */
export function uploadLabel(picture: AttachedPicture): string {
	if (picture.state === "waiting") {
		return "Waiting to upload";
	}
	// All of it is sent: the server is saving it.
	return picture.progress >= 1
		? "Saving the picture"
		: `Uploading, ${percent(picture)}%`;
}

function Tile({
	picture,
	label,
	locked,
	onRemove,
	onRetry,
}: {
	picture: AttachedPicture;
	/** "Picture 1". */
	label: string;
	/** The post is being sent: nothing can be taken out. */
	locked: boolean;
	onRemove: () => void;
	onRetry: () => void;
}) {
	// A photo the browser cannot draw (HEIC), until its stored copy is there.
	const [unseen, setUnseen] = useState<string | null>(null);
	const src =
		unseen === picture.preview ? picture.upload?.url : picture.preview;
	const busy = picture.state === "waiting" || picture.state === "uploading";
	const failed = picture.state === "failed";
	return (
		<li
			aria-label={label}
			className={cn(
				"relative size-24 shrink-0 overflow-hidden rounded-xl bg-muted",
				failed && "ring-2 ring-destructive"
			)}
			data-picture={picture.state}
		>
			{src ? (
				// biome-ignore lint/a11y/noNoninteractiveElementInteractions: onError is a load event (HEIC cannot be drawn), not a user interaction
				// biome-ignore lint/performance/noImgElement: a file picked in this page; no loader can read it
				<img
					alt=""
					className={cn(
						"size-full object-cover transition-opacity motion-reduce:transition-none",
						(busy || failed) && "opacity-50"
					)}
					height={96}
					onError={() => setUnseen(picture.preview)}
					src={src}
					width={96}
				/>
			) : (
				<span className="flex size-full items-center justify-center text-muted-foreground">
					<ImageIcon aria-hidden="true" className="size-6" />
				</span>
			)}
			{busy ? (
				<span
					aria-label={`${label}: ${uploadLabel(picture)}`}
					aria-valuemax={100}
					aria-valuemin={0}
					aria-valuenow={percent(picture)}
					className="absolute inset-x-2 bottom-2 h-1.5 overflow-hidden rounded-full bg-background/80"
					role="progressbar"
				>
					<span
						className={cn(
							"block h-full rounded-full bg-brand transition-[width] duration-200 ease-out motion-reduce:transition-none",
							picture.progress >= 1 &&
								"animate-pulse motion-reduce:animate-none"
						)}
						style={{ width: `${percent(picture)}%` }}
					/>
				</span>
			) : null}
			{failed ? (
				<button
					aria-label={`Try ${label.toLowerCase()} again`}
					className="absolute inset-0 flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
					onClick={onRetry}
					type="button"
				>
					<span className="flex size-9 items-center justify-center rounded-full bg-background/90 text-foreground">
						<RotateCwIcon aria-hidden="true" className="size-4" />
					</span>
				</button>
			) : null}
			{locked ? null : (
				<button
					aria-label={`Remove ${label.toLowerCase()}`}
					className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-background/90 text-foreground outline-none after:absolute after:-inset-2 hover:bg-background focus-visible:ring-2 focus-visible:ring-ring"
					onClick={onRemove}
					// Keep the caret, and a phone's keyboard, where they are.
					onMouseDown={(event) => event.preventDefault()}
					type="button"
				>
					<XIcon aria-hidden="true" className="size-4" />
				</button>
			)}
		</li>
	);
}

/** The pictures of a draft: how far they are, and a button to take one out. */
export function PictureStrip({
	pictures,
	locked = false,
	className,
}: {
	pictures: PictureAttachments;
	locked?: boolean;
	className?: string;
}) {
	const { items, store } = pictures;
	const errors = [...new Set(items.flatMap(({ error }) => error ?? []))];
	if (items.length === 0) {
		return null;
	}
	return (
		<div className={cn("min-w-0", className)}>
			<ul
				aria-label="Pictures to post"
				className="flex gap-2 overflow-x-auto p-0.5 [scrollbar-width:none]"
			>
				{items.map((picture, index) => (
					<Tile
						key={picture.id}
						label={`Picture ${index + 1}`}
						locked={locked}
						onRemove={() => store.remove(picture.id)}
						onRetry={() => store.retry(picture.id)}
						picture={picture}
					/>
				))}
			</ul>
			{errors.length > 0 ? (
				<p className="mt-1.5 text-destructive text-sm" role="alert">
					{errors.join(" ")}
				</p>
			) : null}
		</div>
	);
}
