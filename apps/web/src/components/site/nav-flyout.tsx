"use client";

import { cn } from "@hype/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
	type FocusEvent,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";

import { isActivePath, type NavChild } from "@/config/nav";

import { IntentLink } from "./intent-link";
import {
	FLYOUT_CLOSE_MS,
	FLYOUT_GAP,
	FLYOUT_OPEN_MS,
	flyoutLeft,
	flyoutStep,
	flyoutTop,
	isFlyoutEnterKey,
} from "./nav-flyout-model";
import { FOCUS } from "./nav-row";

/** How the flyout was opened: a resting pointer, keyboard focus, or a tap or
 *  click on the arrow (which keeps it open until a tap outside it). */
type Via = "hover" | "focus" | "tap";

/** The one flyout that is open: opening another closes it. */
let shown: (() => void) | null = null;

const ITEM =
	"flex items-center rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground";

/**
 * A rail row with pages under it, and those pages as a flyout beside the
 * open rail (titan#893), so a player reaches a page without opening the
 * section first.
 * - Pointer: it opens after the pointer rests on the row a moment and stays
 *   open while the pointer crosses into it.
 * - Keyboard: it opens when the row gets focus; ArrowRight or ArrowDown move
 *   into it, the arrow keys, Home and End move through it, Esc or ArrowLeft
 *   close it and go back to the row.
 * - Touch (an iPad has no hover): a tap on the arrow at the row's end opens
 *   it; a tap on the row's name still opens the page.
 * It lies outside the rail (a portal), as the rail clips what overflows it,
 * and while it is open the rail stays open (`[data-popup-open]`, rail.css).
 */
export function NavFlyout({
	children,
	href,
	items,
	onNavigate,
	title,
}: {
	/** The row's own link. */
	children: ReactNode;
	href: Route;
	/** The pages under the row that this viewer may see. */
	items: NavChild[];
	onNavigate?: () => void;
	title: string;
}) {
	const pathname = usePathname();
	const [via, setVia] = useState<Via | null>(null);
	const open = via !== null;
	const row = useRef<HTMLDivElement>(null);
	const panel = useRef<HTMLDivElement>(null);
	const timer = useRef<number | undefined>(undefined);
	/** The next focus on the row is a return from the flyout: stay closed. */
	const skipFocus = useRef<boolean>(false);
	/** Move the focus to the first link once the flyout is placed. */
	const focusFirst = useRef<boolean>(false);
	const panelId = useId();

	const close = useCallback(() => {
		window.clearTimeout(timer.current);
		if (shown === close) {
			shown = null;
		}
		setVia(null);
	}, []);
	const show = useCallback(
		(how: Via) => {
			window.clearTimeout(timer.current);
			if (shown && shown !== close) {
				shown();
			}
			shown = close;
			setVia(how);
		},
		[close]
	);
	const later = (run: () => void, ms: number) => {
		window.clearTimeout(timer.current);
		timer.current = window.setTimeout(run, ms);
	};

	// A new page closes it, also one opened from the flyout.
	const at = useRef(pathname);
	useEffect(() => {
		if (at.current !== pathname) {
			at.current = pathname;
			close();
		}
	}, [pathname, close]);

	useEffect(
		() => () => {
			window.clearTimeout(timer.current);
			if (shown === close) {
				shown = null;
			}
		},
		[close]
	);

	// Closes on a tap or click outside it, Esc, a new window size, or the
	// rail's list scrolling under it. The page's own scroll moves neither.
	useEffect(() => {
		if (!open) {
			return;
		}
		const inside = (node: EventTarget | null) =>
			node instanceof Node &&
			Boolean(row.current?.contains(node) || panel.current?.contains(node));
		const down = (event: globalThis.PointerEvent) => {
			if (!inside(event.target)) {
				close();
			}
		};
		const key = (event: globalThis.KeyboardEvent) => {
			if (event.key === "Escape") {
				close();
			}
		};
		const scroll = (event: Event) => {
			const box = event.target;
			if (box instanceof Element && row.current && box.contains(row.current)) {
				close();
			}
		};
		document.addEventListener("pointerdown", down);
		document.addEventListener("keydown", key);
		document.addEventListener("scroll", scroll, true);
		window.addEventListener("resize", close);
		return () => {
			document.removeEventListener("pointerdown", down);
			document.removeEventListener("keydown", key);
			document.removeEventListener("scroll", scroll, true);
			window.removeEventListener("resize", close);
		};
	}, [open, close]);

	// Placed beside the open rail, level with the row, inside the window.
	useLayoutEffect(() => {
		const box = panel.current;
		const line = row.current;
		if (!(open && box && line)) {
			return;
		}
		const rect = line.getBoundingClientRect();
		const rail = line.closest<HTMLElement>(".rail");
		let left = rect.right + FLYOUT_GAP;
		if (rail) {
			const edges = rail.getBoundingClientRect();
			left = flyoutLeft({
				pad: Number.parseFloat(getComputedStyle(rail).paddingLeft) || 0,
				quietRight: document.documentElement.hasAttribute("data-quiet")
					? edges.right
					: undefined,
				railLeft: edges.left,
				rem:
					Number.parseFloat(
						getComputedStyle(document.documentElement).fontSize
					) || 16,
			});
		}
		box.style.left = `${left}px`;
		box.style.top = `${flyoutTop(rect.top, box.offsetHeight, window.innerHeight)}px`;
		if (focusFirst.current) {
			focusFirst.current = false;
			box.querySelector<HTMLElement>("a")?.focus();
		}
	}, [open]);

	const onPointerEnter = (event: PointerEvent) => {
		if (event.pointerType !== "mouse") {
			return;
		}
		if (open) {
			window.clearTimeout(timer.current);
		} else {
			later(() => show("hover"), FLYOUT_OPEN_MS);
		}
	};
	const onPointerLeave = (event: PointerEvent) => {
		if (event.pointerType !== "mouse") {
			return;
		}
		if (!open) {
			window.clearTimeout(timer.current);
		} else if (via === "hover") {
			later(close, FLYOUT_CLOSE_MS);
		}
	};
	const onBlur = (event: FocusEvent) => {
		const next = event.relatedTarget;
		const staying =
			next instanceof Node &&
			(row.current?.contains(next) || panel.current?.contains(next));
		if (!staying && via !== "hover") {
			close();
		}
	};
	/** Back to the row's link, with the flyout closed. */
	const back = () => {
		skipFocus.current = true;
		close();
		row.current?.querySelector<HTMLElement>("a")?.focus();
	};

	const onRowFocus = (event: FocusEvent) => {
		const target = event.target as HTMLElement;
		if (target.tagName !== "A") {
			return;
		}
		if (skipFocus.current) {
			skipFocus.current = false;
			return;
		}
		if (!open && target.matches(":focus-visible")) {
			show("focus");
		}
	};
	const onRowKeyDown = (event: KeyboardEvent) => {
		if ((event.target as HTMLElement).tagName !== "A") {
			return;
		}
		if (isFlyoutEnterKey(event.key)) {
			event.preventDefault();
			if (open) {
				panel.current?.querySelector<HTMLElement>("a")?.focus();
			} else {
				focusFirst.current = true;
				show("focus");
			}
		} else if (event.key === "Escape" && open) {
			event.preventDefault();
			close();
		}
	};
	const onPanelKeyDown = (event: KeyboardEvent) => {
		if (event.key === "Tab") {
			event.preventDefault();
			back();
			return;
		}
		const links = [
			...(panel.current?.querySelectorAll<HTMLElement>("a") ?? []),
		];
		const step = flyoutStep(
			event.key,
			links.indexOf(document.activeElement as HTMLElement),
			links.length
		);
		if (step === null) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		if (step === "close") {
			back();
		} else {
			links[step]?.focus();
		}
	};
	const go = () => {
		close();
		onNavigate?.();
	};

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: the focus, keys and pointer come from the row's link and arrow inside; the box only watches them
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: the focus, keys and pointer come from the row's link and arrow inside; the box only watches them
		<div
			className="relative"
			data-popup-open={open || undefined}
			onBlur={onBlur}
			onFocus={onRowFocus}
			onKeyDown={onRowKeyDown}
			onPointerEnter={onPointerEnter}
			onPointerLeave={onPointerLeave}
			ref={row}
		>
			{children}
			{/* Not a tab stop: the keyboard opens the flyout from the row. */}
			<button
				aria-controls={open ? panelId : undefined}
				aria-expanded={open}
				aria-label={`${title} pages`}
				className={cn(
					"rail-flyout-arrow text-muted-foreground hover:text-foreground",
					FOCUS
				)}
				onClick={() => (open && via !== "hover" ? close() : show("tap"))}
				tabIndex={-1}
				type="button"
			>
				<ChevronRightIcon
					aria-hidden="true"
					className={cn("size-4 transition-transform", open && "rotate-180")}
					strokeWidth={2}
				/>
			</button>
			{open
				? createPortal(
						// biome-ignore lint/a11y/useSemanticElements: a group of links, not a form
						// biome-ignore lint/a11y/noNoninteractiveElementInteractions: the keys come from the links inside; the pointer only keeps it open
						<div
							aria-label={`${title} pages`}
							className="rail-flyout fixed z-50 flex max-h-[calc(100dvh-1rem)] w-60 flex-col rounded-lg bg-popover text-popover-foreground shadow-md"
							id={panelId}
							onBlur={onBlur}
							onKeyDown={onPanelKeyDown}
							onPointerEnter={onPointerEnter}
							onPointerLeave={onPointerLeave}
							ref={panel}
							role="group"
						>
							{/* The list scrolls inside the panel: `.rail-flyout` runs its
							    open animation on the panel, which would drop the shared
							    scroll fade (#1120) if the panel scrolled itself. */}
							<div className="flex min-h-0 flex-col overflow-y-auto overscroll-contain p-1">
								<IntentLink
									aria-current={pathname === href ? "page" : undefined}
									className={cn(ITEM, "font-bold")}
									href={href}
									onClick={go}
								>
									{title}
								</IntentLink>
								<ul className="mt-0.5 border-border border-t pt-0.5">
									{items.map((child) => {
										const here = isActivePath(pathname, child.href);
										return (
											<li key={child.href}>
												<IntentLink
													aria-current={
														pathname === child.href ? "page" : undefined
													}
													className={cn(
														ITEM,
														here
															? "font-semibold text-foreground"
															: "text-muted-foreground"
													)}
													href={child.href}
													onClick={go}
												>
													{child.title}
												</IntentLink>
											</li>
										);
									})}
								</ul>
							</div>
						</div>,
						document.body
					)
				: null}
		</div>
	);
}
