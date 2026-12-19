"use client";

import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { cn } from "@hype/ui/lib/utils";
import { PanelRightIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useHomeWidgets } from "./home-widgets-provider";
import { WidgetList } from "./widget-list";
import type { WidgetSeed } from "./widget-seed";

/** The history entry the open drawer adds, so Back closes it. */
const STATE_KEY = "titanWidgets";

const isOurs = (state: unknown) =>
	typeof state === "object" && state !== null && STATE_KEY in state;

/**
 * Below `xl` the right panel has no column: a header button opens the same
 * widgets, in the player's order, in a bottom drawer (half the screen, the
 * list scrolls inside, #760). Back closes the drawer instead of leaving the
 * page.
 */
export function WidgetDrawer({
	className,
	seed,
}: {
	className?: string;
	seed: WidgetSeed;
}) {
	const [open, setOpen] = useState(false);
	const { setEditing } = useHomeWidgets();
	const pushed = useRef<boolean>(false);

	const show = () => {
		window.history.pushState({ [STATE_KEY]: true }, "");
		pushed.current = true;
		setOpen(true);
	};
	const hide = useCallback(() => {
		setOpen(false);
		setEditing(false);
		if (pushed.current && isOurs(window.history.state)) {
			pushed.current = false;
			window.history.back();
		}
	}, [setEditing]);

	useEffect(() => {
		if (!open) {
			return;
		}
		const onPop = () => {
			pushed.current = false;
			setOpen(false);
			setEditing(false);
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, [open, setEditing]);

	return (
		<>
			<button
				aria-expanded={open}
				aria-haspopup="dialog"
				className={cn(
					"inline-flex items-center gap-1.5 self-center rounded-full px-3 py-1 font-semibold text-muted-foreground text-sm outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
					className
				)}
				// The quiet look has no right column: the button shows on wide
				// screens too.
				data-quiet-show=""
				onClick={show}
				type="button"
			>
				<PanelRightIcon aria-hidden="true" className="size-4" />
				Widgets
			</button>
			<BottomSheet
				onOpenChange={(next) => (next ? show() : hide())}
				open={open}
				title="Widgets"
			>
				<SheetBody className="px-3 pt-3 pb-6">
					<WidgetList roomy seed={seed} />
				</SheetBody>
			</BottomSheet>
		</>
	);
}
