/**
 * A folding tree with drawn branch lines, after React Bits' Branched Menu
 * (https://www.reactbits.dev/c/micro/branched-menu, MIT + Commons Clause).
 * Each section folds on its own and has its own active child: the branch to
 * that child is drawn in the accent colour as the section opens.
 */
import { cn } from "cn";
import { ChevronRightIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";

import "./branched-menu.css";

export interface BranchedMenuChild {
	label: ReactNode;
	/** Shown after the label, e.g. a status tag. */
	meta?: ReactNode;
	/** Tooltip of the row. */
	title?: string;
	value: string;
}

export interface BranchedMenuSection {
	/** The child whose branch is drawn in the accent colour. */
	active?: string;
	children: BranchedMenuChild[];
	key: string;
	label: ReactNode;
	/** Shown at the end of the header row, e.g. a count. */
	meta?: ReactNode;
	/** Tooltip of the header row (the full text when the label is cut off). */
	title?: string;
}

interface BranchedMenuProps {
	"aria-label"?: string;
	className?: string;
	/** Sections open at first, by index. */
	defaultOpen?: number[];
	/** Where child rows start, in px. Branches end just before it. */
	indent?: number;
	/** Draws a section's rows only once it was opened: for long trees. */
	lazy?: boolean;
	/** Called with the keys of the open sections when one opens or folds. */
	onOpenChange?: (open: ReadonlySet<string>) => void;
	onSelect?: (section: BranchedMenuSection, child: BranchedMenuChild) => void;
	/** The curve of each branch, in px. */
	radius?: number;
	/** Height of a child row, in px. */
	rowHeight?: number;
	sections: BranchedMenuSection[];
	/** Sections open at first, by key, instead of `defaultOpen`. */
	startOpen?: ReadonlySet<string>;
	/** The trunk line's x position, in px. */
	trunk?: number;
}

const PAD = 6;
const NO_ROWS: BranchedMenuChild[] = [];

export function BranchedMenu({
	"aria-label": ariaLabel,
	className,
	defaultOpen = [0],
	indent = 40,
	lazy = false,
	onOpenChange,
	onSelect,
	radius = 10,
	rowHeight = 32,
	sections,
	startOpen,
	trunk = 14,
}: BranchedMenuProps) {
	const [open, setOpen] = useState<ReadonlySet<string>>(
		() =>
			startOpen ??
			new Set(
				defaultOpen
					.map((i) => sections[i]?.key)
					.filter((key): key is string => key !== undefined)
			)
	);
	// Kept after a section folds, so its rows are there while it closes.
	const [drawn, setDrawn] = useState(open);
	const toggle = (key: string) => {
		setDrawn((prev) => new Set(prev).add(key));
		const next = new Set(open);
		if (!next.delete(key)) {
			next.add(key);
		}
		setOpen(next);
		onOpenChange?.(next);
	};

	const r = Math.min(radius, rowHeight / 2 - 2);
	const endX = indent - 8;
	const rowY = (k: number) => PAD + k * rowHeight + rowHeight / 2;
	const branch = (k: number) =>
		`M ${trunk} ${rowY(k) - r} A ${r} ${r} 0 0 0 ${trunk + r} ${rowY(k)} H ${endX}`;
	const reach = (k: number) =>
		`M ${trunk} 0 V ${rowY(k) - r} A ${r} ${r} 0 0 0 ${trunk + r} ${rowY(k)} H ${endX}`;
	const length = (k: number) =>
		rowY(k) - r + (Math.PI * r) / 2 + (endX - trunk - r);

	return (
		<nav
			aria-label={ariaLabel}
			className={cn("branched-menu", className)}
			style={
				{
					"--bm-indent": `${indent}px`,
					"--bm-row": `${rowHeight}px`,
				} as CSSProperties
			}
		>
			{sections.map((section) => {
				const isOpen = open.has(section.key);
				const kids =
					lazy && !drawn.has(section.key) ? NO_ROWS : section.children;
				const bodyH = PAD * 2 + kids.length * rowHeight;
				return (
					<div
						className="branched-menu__section"
						data-open={isOpen ? "" : undefined}
						key={section.key}
					>
						<span aria-hidden="true" className="branched-menu__marker" />
						<button
							aria-expanded={isOpen}
							className="branched-menu__head"
							onClick={() => toggle(section.key)}
							title={section.title}
							type="button"
						>
							<span className="branched-menu__head-label">{section.label}</span>
							{section.meta ? (
								<span className="branched-menu__head-meta">{section.meta}</span>
							) : null}
							<ChevronRightIcon
								aria-hidden="true"
								className="branched-menu__chevron"
							/>
						</button>
						<div className="branched-menu__body" inert={!isOpen}>
							<div className="branched-menu__fold">
								<div className="branched-menu__tree" style={{ height: bodyH }}>
									<svg
										aria-hidden="true"
										className="branched-menu__lines"
										height={bodyH}
										width={indent}
									>
										{kids.length > 0 ? (
											<path
												className="branched-menu__base"
												d={`M ${trunk} 0 V ${rowY(kids.length - 1) - r}`}
											/>
										) : null}
										{kids.map((kid, k) => (
											<path
												className="branched-menu__base"
												d={branch(k)}
												key={kid.value}
											/>
										))}
										{kids.map((kid, k) => {
											const len = length(k);
											const on = isOpen && kid.value === section.active;
											return (
												<path
													className="branched-menu__reach"
													d={reach(k)}
													key={kid.value}
													style={{
														strokeDasharray: len,
														strokeDashoffset: on ? 0 : len,
													}}
												/>
											);
										})}
									</svg>
									{kids.map((kid) => {
										const content = (
											<>
												<span className="branched-menu__label">
													{kid.label}
												</span>
												{kid.meta ? (
													<span className="branched-menu__meta">
														{kid.meta}
													</span>
												) : null}
											</>
										);
										const active =
											kid.value === section.active ? "" : undefined;
										return onSelect ? (
											<button
												className="branched-menu__item"
												data-active={active}
												key={kid.value}
												onClick={() => onSelect(section, kid)}
												title={kid.title}
												type="button"
											>
												{content}
											</button>
										) : (
											<div
												className="branched-menu__item"
												data-active={active}
												key={kid.value}
												title={kid.title}
											>
												{content}
											</div>
										);
									})}
								</div>
							</div>
						</div>
					</div>
				);
			})}
		</nav>
	);
}
