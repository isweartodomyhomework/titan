"use client";

// The choices inside the avatar picker (avatar-picker.tsx): the class and
// paint of a class portrait, and the class of a "My loadout" picture.

import {
	AVATAR_CLASSES,
	AVATAR_PAINTS,
	type AvatarClass,
	type AvatarPaintId,
	classPortraitPath,
} from "@hype/contracts/avatar-choice";
import type { WornClassLook } from "@hype/contracts/worn-look";
import { Button } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";

import { classTitle } from "@/components/tf2/classes";

const PICKED = "ring-2 ring-foreground ring-offset-2 ring-offset-background";

/** The nine classes, each drawn on the chosen paint. */
export function ClassChoices({
	paint,
	picked,
	onPick,
}: {
	paint: AvatarPaintId;
	picked: AvatarClass;
	onPick: (tfClass: AvatarClass) => void;
}) {
	return (
		<fieldset>
			<legend className="mb-2 font-medium text-sm">Class</legend>
			<div className="grid grid-cols-5 gap-2 sm:grid-cols-9">
				{AVATAR_CLASSES.map((tfClass) => (
					<button
						aria-label={classTitle(tfClass)}
						aria-pressed={picked === tfClass}
						className={cn(
							"overflow-hidden rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
							picked === tfClass && PICKED
						)}
						key={tfClass}
						onClick={() => onPick(tfClass)}
						title={classTitle(tfClass)}
						type="button"
					>
						{/* biome-ignore lint/performance/noImgElement: a server-drawn PNG, cached a week */}
						<img
							alt=""
							className="block aspect-square w-full"
							decoding="async"
							height={64}
							loading="lazy"
							src={classPortraitPath(tfClass, paint)}
							width={64}
						/>
					</button>
				))}
			</div>
		</fieldset>
	);
}

/** The eight TF2 paints, as swatches. */
export function PaintChoices({
	picked,
	onPick,
}: {
	picked: AvatarPaintId;
	onPick: (paint: AvatarPaintId) => void;
}) {
	return (
		<fieldset>
			<legend className="mb-2 font-medium text-sm">
				Paint:{" "}
				<span className="text-muted-foreground">
					{AVATAR_PAINTS.find((p) => p.id === picked)?.name}
				</span>
			</legend>
			<div className="flex flex-wrap gap-2.5">
				{AVATAR_PAINTS.map((paint) => (
					<button
						aria-label={paint.name}
						aria-pressed={picked === paint.id}
						className={cn(
							"size-8 rounded-full border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
							picked === paint.id && PICKED
						)}
						key={paint.id}
						onClick={() => onPick(paint.id)}
						style={{
							background: `radial-gradient(circle at 50% 36%, ${paint.glow}, ${paint.base} 55%, ${paint.edge})`,
						}}
						title={paint.name}
						type="button"
					/>
				))}
			</div>
		</fieldset>
	);
}

/** What the "My loadout" picture can show, and why it cannot. */
export type LoadoutState =
	| { state: "loading" }
	| { state: "error"; retry: () => void }
	| { state: "none" }
	| { looks: readonly WornClassLook[]; state: "ready" };

/** The classes the player has worn on Titan servers, and the drawing's state. */
export function LoadoutChoices({
	drawing,
	failed,
	looks,
	picked,
	onPick,
}: {
	drawing: boolean;
	failed: boolean;
	looks: LoadoutState;
	picked: AvatarClass | null;
	onPick: (tfClass: AvatarClass) => void;
}) {
	if (looks.state === "loading") {
		return <p className="text-muted-foreground text-sm">Loading your looks.</p>;
	}
	if (looks.state === "error") {
		return (
			<div className="space-y-2">
				<p className="text-muted-foreground text-sm">
					Your looks could not be loaded.
				</p>
				<Button onClick={looks.retry} size="sm" variant="outline">
					Try again
				</Button>
			</div>
		);
	}
	if (looks.state === "none") {
		return (
			<p className="text-muted-foreground text-sm">
				Play a round on a Titan server and the look you wear there can be your
				avatar.
			</p>
		);
	}
	let note = "Your head and shoulders, as you last wore this class in game.";
	if (drawing) {
		note = "Drawing your look.";
	} else if (failed) {
		note =
			"Your look could not be drawn on this device. Try on a computer, or pick another avatar.";
	}
	return (
		<div className="space-y-2">
			{looks.looks.length > 1 ? (
				<fieldset className="flex flex-wrap gap-2">
					<legend className="sr-only">Class</legend>
					{looks.looks.map((look) => (
						<Button
							aria-pressed={picked === look.class}
							key={look.class}
							onClick={() => onPick(look.class)}
							size="sm"
							variant={picked === look.class ? "default" : "outline"}
						>
							{classTitle(look.class)}
						</Button>
					))}
				</fieldset>
			) : null}
			<p
				aria-live="polite"
				className={cn(
					"text-sm",
					failed ? "text-destructive" : "text-muted-foreground"
				)}
				role="status"
			>
				{note}
			</p>
		</div>
	);
}
