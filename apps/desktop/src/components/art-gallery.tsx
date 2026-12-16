// Pictures on the Downloads page: the cover on each card (a button that
// opens the details) and the details dialog with its screenshot gallery.
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { cn } from "cn";
import type { ReactNode } from "react";
import { useState } from "react";

import type { Art } from "../lib/pack-art";
import type { ViewMode } from "../lib/view-mode";

/** The card's picture, or `fallback` (the pack icon) when there is no art. */
export function ArtCover({
	art,
	fallback,
	name,
	onOpen,
	view,
}: {
	art: Art | null;
	fallback: ReactNode;
	name: string;
	onOpen: () => void;
	view: ViewMode;
}) {
	return (
		<button
			aria-label={`${name}: details`}
			className={cn(
				"flex shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-muted/60 outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-ring",
				view === "grid" ? "aspect-video w-full" : "size-14"
			)}
			onClick={onOpen}
			type="button"
		>
			{art ? (
				// biome-ignore lint/performance/noImgElement: a Vite app, no next/image; bundled pack art (lib/pack-art.ts)
				<img
					alt=""
					className="pointer-events-none size-full object-contain"
					draggable={false}
					height={270}
					src={art.cover}
					width={480}
				/>
			) : (
				fallback
			)}
		</button>
	);
}

function Gallery({ art, title }: { art: Art; title: string }) {
	const [index, setIndex] = useState(0);
	const pictures = art.shots.length > 0 ? art.shots : [art.cover];
	const shown = pictures[index] ?? pictures[0];
	return (
		<div className="space-y-2">
			<div className="flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-black">
				{/* biome-ignore lint/performance/noImgElement: a Vite app, no next/image; bundled pack art */}
				<img
					alt={`${title}, screenshot ${index + 1} of ${pictures.length}`}
					className="size-full object-contain"
					height={576}
					src={shown}
					width={1024}
				/>
			</div>
			{pictures.length > 1 ? (
				<div className="flex gap-2">
					{pictures.map((src, i) => (
						<button
							aria-label={`Screenshot ${i + 1}`}
							aria-pressed={i === index}
							className={cn(
								"aspect-video w-20 cursor-pointer overflow-hidden rounded-md bg-black opacity-60 outline-none transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring",
								i === index && "opacity-100 ring-2 ring-brand"
							)}
							key={src}
							onClick={() => setIndex(i)}
							type="button"
						>
							{/* biome-ignore lint/performance/noImgElement: a Vite app, no next/image; bundled pack art */}
							<img
								alt=""
								className="pointer-events-none size-full object-cover"
								draggable={false}
								height={45}
								src={src}
								width={80}
							/>
						</button>
					))}
				</div>
			) : null}
		</div>
	);
}

/** Details for a pack or an extra: gallery, words, figures and actions. */
export function DetailDialog({
	art,
	children,
	description,
	onOpenChange,
	open,
	title,
}: {
	art: Art | null;
	children: ReactNode;
	description: string;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	title: string;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="gap-5 p-5 sm:max-w-2xl">
				<DialogHeader className="pr-8">
					<DialogTitle className="font-display font-extrabold text-2xl uppercase tracking-tight">
						{title}
					</DialogTitle>
					{description ? (
						<DialogDescription>{description}</DialogDescription>
					) : null}
				</DialogHeader>
				{art ? <Gallery art={art} title={title} /> : null}
				{children}
			</DialogContent>
		</Dialog>
	);
}
