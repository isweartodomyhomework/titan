"use client";

/*
 * The pictures of a post, in Update Night's card stack. Ported from Update
 * Night's attachment carousel, adapted from Bencho's Carousel block
 * (https://github.com/cabralorenzo/bencho, blocks/carousel).
 * Copyright (c) 2026 Lorenzo Cabra. MIT License: the copyright notice and the
 * permission notice in LICENSE (in this folder) are kept with all copies or
 * substantial portions.
 *
 * One picture stands on its own, the full width of the post column. Two to
 * six stand on a ring; more open from the viewer ("+N"). Every picture keeps
 * its own shape and is never cut: they share one box, as tall as the tallest
 * (no taller than 4:5, and no taller than --ps-max-h), worked out before they
 * load when the size is known. A click on the front one opens it whole in
 * the site's one viewer (media-viewer).
 */

import type { CSSProperties } from "react";
import { useMemo, useState } from "react";

import {
	createViewerHandle,
	MediaViewer,
	type ViewerItem,
	ViewerTrigger,
} from "@/components/media-viewer/media-viewer";
import { platform } from "@/lib/platform";

import "./photo-stack.css";
import { PictureRetries } from "./picture-retries";
import { StackCard } from "./stack-card";
import {
	boxRatio,
	FALLBACK_RATIO,
	photoAlt,
	photoRatio,
	RING_MAX,
	type StackPhoto,
} from "./stack-geometry";
import { StackRing } from "./stack-ring";

export function PhotoStack({
	className,
	eager = false,
	photos,
}: {
	className?: string;
	/** Load the first picture at once, for a post that is on screen first. */
	eager?: boolean;
	/** The post's pictures, first one first. */
	photos: StackPhoto[];
}) {
	const [handle] = useState(createViewerHandle);
	// A picture that fails to load leaves the stack, rather than an empty frame.
	// Where the platform says so it leaves a retry button (picture-retries).
	const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
	const drop = (id: string) => setBroken((current) => new Set(current).add(id));
	const restore = (id: string) =>
		setBroken((current) => {
			const next = new Set(current);
			next.delete(id);
			return next;
		});
	const gone =
		platform().failedPicture === "retry"
			? photos.filter((photo) => broken.has(photo.id))
			: [];
	// The shape of a picture that came with no size, read once it loads.
	const [measured, setMeasured] = useState<Readonly<Record<string, number>>>(
		{}
	);
	const measure = (id: string, ratio: number) =>
		setMeasured((current) =>
			current[id] === ratio ? current : { ...current, [id]: ratio }
		);

	const kept = useMemo(
		() =>
			photos
				.filter((photo) => !broken.has(photo.id))
				.map((photo, index, all) => ({
					...photo,
					alt: photoAlt(photo.alt, index, all.length),
				})),
		[photos, broken]
	);
	const items = useMemo(
		() =>
			kept.map(
				(photo): ViewerItem => ({
					alt: photo.alt,
					caption:
						photos.find((p) => p.id === photo.id)?.alt.trim() || undefined,
					height: photo.height || undefined,
					id: photo.id,
					src: photo.url,
					thumb: photo.thumb,
					width: photo.width || undefined,
				})
			),
		[kept, photos]
	);

	const [first] = kept;
	if (!first) {
		return gone.length > 0 ? (
			<div className={className}>
				<PictureRetries onBack={restore} photos={gone} />
			</div>
		) : null;
	}
	const ring = kept.slice(0, RING_MAX);
	const ratios = ring.map(
		(photo) =>
			photoRatio(photo.width, photo.height) ??
			measured[photo.id] ??
			FALLBACK_RATIO
	);
	const frame = { "--ps-ratio": boxRatio(ratios) } as CSSProperties;
	const own = { "--ps-own": ratios[0] ?? FALLBACK_RATIO } as CSSProperties;

	return (
		<div className={className}>
			<div className="ps" style={frame}>
				<MediaViewer handle={handle} items={items}>
					{kept.length === 1 ? (
						<ViewerTrigger
							aria-label={`Open ${first.alt}`}
							className="ps-single"
							itemId={first.id}
							style={own}
						>
							{(imageRef) => (
								<StackCard
									eager={eager}
									imageRef={imageRef}
									onBroken={() => drop(first.id)}
									onMeasure={(ratio) => measure(first.id, ratio)}
									photo={first}
									ratio={ratios[0] ?? FALLBACK_RATIO}
								/>
							)}
						</ViewerTrigger>
					) : (
						<StackRing
							eager={eager}
							label="Pictures"
							more={kept.length - ring.length}
							onBroken={drop}
							onMeasure={measure}
							onOpen={(index) => {
								const photo = kept[index];
								if (photo) {
									handle.open(photo.id);
								}
							}}
							photos={ring}
							ratios={ratios}
						/>
					)}
				</MediaViewer>
			</div>
			<PictureRetries onBack={restore} photos={gone} />
		</div>
	);
}
