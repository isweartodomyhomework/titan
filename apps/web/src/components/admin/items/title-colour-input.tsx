"use client";

import {
	blendTitleGradient,
	formatTitleGradient,
	parseTitleGradient,
	TITLE_GRADIENT_DEFAULT_PERIOD,
	TITLE_GRADIENT_MAX_PERIOD,
	TITLE_GRADIENT_MAX_STOPS,
	TITLE_GRADIENT_MIN_STOPS,
	type TitleGradient,
	type TitleGradientMode,
	titleGradient,
	titleGradientStyle,
} from "@hype/contracts/title-gradient";
import { Button } from "@hype/ui/components/button";
import { ColorPicker } from "@hype/ui/components/color-picker";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

import { NumberBox } from "./editor-inputs";
import { hexColor } from "./items-format";

const MODES: readonly { label: string; mode: TitleGradientMode }[] = [
	{ label: "Moves left to right", mode: "sweep" },
	{ label: "Pulses", mode: "pulse" },
];

/** The gradient as the title shows it, on the site's dark tag. */
function GradientPreview({ gradient }: { gradient: TitleGradient }) {
	const look = titleGradientStyle(gradient);
	return (
		<span className="inline-flex w-fit rounded-md bg-black px-3 py-1.5 font-bold text-sm">
			<span
				className={cn("flair-name--spectrum flair-anim", look.className)}
				data-title-gradient={gradient.mode}
				style={look.style as CSSProperties}
			>
				Title preview
			</span>
		</span>
	);
}

/**
 * A title's colour (#1343): one colour (`solid`, the editor's colour input)
 * or a gradient that moves left to right or pulses, with its own colours.
 * Writes the item function: "RRGGBB" or a spec like "sweep 7 FF0000 0000FF".
 */
export function TitleColourInput({
	onChange,
	solid,
	value,
}: {
	onChange: (value: string) => void;
	solid: ReactNode;
	value: string | undefined;
}) {
	const gradient = parseTitleGradient(value);
	const write = (next: TitleGradient | null) => {
		if (next) {
			onChange(formatTitleGradient(next));
		}
	};
	const startGradient = () => {
		const first = hexColor(value)?.slice(1).toUpperCase() ?? "E7B53B";
		write(titleGradient("sweep", [first, "FFFFFF", first]));
	};

	return (
		<div className="grid gap-3">
			<div className="flex gap-2">
				<Button
					onClick={() =>
						gradient ? onChange(gradient.stops[0] ?? "") : undefined
					}
					size="sm"
					type="button"
					variant={gradient ? "ghost" : "secondary"}
				>
					One colour
				</Button>
				<Button
					onClick={() => (gradient ? undefined : startGradient())}
					size="sm"
					type="button"
					variant={gradient ? "secondary" : "ghost"}
				>
					Gradient
				</Button>
			</div>
			{gradient ? (
				<Field>
					<FieldLabel>Title gradient</FieldLabel>
					<GradientPreview gradient={gradient} />
					<div className="flex flex-wrap gap-2">
						{MODES.map(({ label, mode }) => (
							<Button
								aria-pressed={gradient.mode === mode}
								key={mode}
								onClick={() =>
									write(titleGradient(mode, gradient.stops, gradient.period))
								}
								size="sm"
								type="button"
								variant={gradient.mode === mode ? "secondary" : "ghost"}
							>
								{label}
							</Button>
						))}
						<NumberBox
							aria-label="Seconds per loop"
							className="w-24"
							decimals={1}
							max={TITLE_GRADIENT_MAX_PERIOD}
							onChange={(period) =>
								write(
									titleGradient(
										gradient.mode,
										gradient.stops,
										period || TITLE_GRADIENT_DEFAULT_PERIOD
									)
								)
							}
							suffix="s"
							value={gradient.period}
						/>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						{gradient.stops.map((stop, index) => (
							<ColorPicker
								className="size-9"
								// biome-ignore lint/suspicious/noArrayIndexKey: stops are positional
								key={index}
								label={`Gradient colour ${index + 1}`}
								onValueChange={(hex) =>
									write(
										titleGradient(
											gradient.mode,
											gradient.stops.map((s, i) =>
												i === index ? hex.slice(1) : s
											),
											gradient.period
										)
									)
								}
								value={`#${stop}`}
							/>
						))}
						{gradient.stops.length < TITLE_GRADIENT_MAX_STOPS ? (
							<Button
								onClick={() =>
									write(
										titleGradient(
											gradient.mode,
											[...gradient.stops, gradient.stops.at(-1) ?? "FFFFFF"],
											gradient.period
										)
									)
								}
								size="sm"
								type="button"
								variant="ghost"
							>
								Add a colour
							</Button>
						) : null}
						{gradient.stops.length > TITLE_GRADIENT_MIN_STOPS ? (
							<Button
								onClick={() =>
									write(
										titleGradient(
											gradient.mode,
											gradient.stops.slice(0, -1),
											gradient.period
										)
									)
								}
								size="sm"
								type="button"
								variant="ghost"
							>
								Remove the last
							</Button>
						) : null}
						<Button
							onClick={() =>
								write(
									titleGradient(
										gradient.mode,
										blendTitleGradient(
											gradient.stops,
											TITLE_GRADIENT_MAX_STOPS
										),
										gradient.period
									)
								)
							}
							size="sm"
							type="button"
							variant="ghost"
						>
							Smooth it out
						</Button>
					</div>
					<FieldDescription>
						Pick 2 to {TITLE_GRADIENT_MAX_STOPS} colours; "Smooth it out" works
						out the shades between them. The game shows the same colours, a bit
						brighter on its dark screen.
					</FieldDescription>
				</Field>
			) : (
				solid
			)}
		</div>
	);
}
