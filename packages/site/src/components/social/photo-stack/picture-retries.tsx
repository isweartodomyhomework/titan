"use client";

/*
 * Where the platform asks for it (the launcher, `failedPicture: "retry"`), a
 * picture of a post that failed to load leaves a retry button instead of
 * just leaving (#743), so the post never looks empty. A picture that loads on
 * a retry rejoins the stack; one that fails again brings the button back.
 */

import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";
import type { MouseEvent } from "react";
import { useState } from "react";

import { RETRY_LABEL } from "@/components/media-viewer/picture-retry";

import type { StackPhoto } from "./stack-geometry";

export function PictureRetries({
	onBack,
	photos,
}: {
	/** The picture loaded on a retry: back in the stack. */
	onBack: (id: string) => void;
	/** The post's pictures that failed. */
	photos: StackPhoto[];
}) {
	return photos.map((photo) => (
		<PictureRetry
			key={photo.id}
			onBack={() => onBack(photo.id)}
			src={photo.thumb ?? photo.url}
		/>
	));
}

function PictureRetry({ onBack, src }: { onBack: () => void; src: string }) {
	const [loading, setLoading] = useState(false);
	const retry = (event: MouseEvent<HTMLButtonElement>) => {
		// Not a press on the post around it.
		event.preventDefault();
		event.stopPropagation();
		if (loading) {
			return;
		}
		setLoading(true);
		// Loaded off the page first, so the stack takes it back only whole.
		const probe = new Image();
		probe.onload = onBack;
		probe.onerror = () => setLoading(false);
		probe.src = src;
	};
	const label = loading ? "Loading picture" : RETRY_LABEL;
	return (
		<button
			aria-disabled={loading}
			className={cn(buttonVariants({ size: "sm", variant: "outline" }), "my-1")}
			onClick={retry}
			type="button"
		>
			{label}
		</button>
	);
}
