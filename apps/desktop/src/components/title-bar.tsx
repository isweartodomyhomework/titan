// The window caption on Windows (`window_chrome` = "custom", #710): no strip
// of its own. Like Backstage and Ground, the page runs up to the top of the
// window and scrolls under it; only the page's progressive blur (page.css)
// sits behind the Windows-style 46×32 minimise / maximise / close buttons,
// drawn with the system's own Segoe MDL2 glyphs. The top of the page is the
// drag region: dragging, Aero snap and double-click to maximise go through
// Windows. A hover on Maximise opens Windows 11's snap layouts, as on the
// native button. The window has no frame to grab, so thin strips along its
// edges resize it.
import type { Window as AppWindow } from "@tauri-apps/api/window";
import { cn } from "cn";
import { useEffect, useRef, useState } from "react";

import { call, isTauri } from "../lib/tauri";

/** Hover time on Maximise before the snap layouts open (Windows 11's own). */
const SNAP_HOVER_MS = 600;

async function appWindow(): Promise<AppWindow | null> {
	if (!isTauri()) {
		return null;
	}
	const { getCurrentWindow } = await import("@tauri-apps/api/window");
	return getCurrentWindow();
}

/** Window state for the buttons: maximised (restore glyph) and focused. */
function useWindowState() {
	const [maximized, setMaximized] = useState(false);
	const [focused, setFocused] = useState(true);
	useEffect(() => {
		let disposed = false;
		const cleanups: (() => void)[] = [];
		appWindow().then(async (win) => {
			if (!win || disposed) {
				return;
			}
			const sync = async () => setMaximized(await win.isMaximized());
			await sync();
			setFocused(await win.isFocused());
			const offResize = await win.onResized(sync);
			const offFocus = await win.onFocusChanged(({ payload }) =>
				setFocused(payload)
			);
			if (disposed) {
				offResize();
				offFocus();
				return;
			}
			cleanups.push(offResize, offFocus);
		});
		return () => {
			disposed = true;
			for (const off of cleanups) {
				off();
			}
		};
	}, []);
	return { focused, maximized, setMaximized };
}

/** Segoe MDL2 Assets code points of the Windows caption buttons. */
const GLYPH = {
	close: "\uE8BB",
	maximize: "\uE922",
	minimize: "\uE921",
	restore: "\uE923",
} as const;

function Glyph({ code }: { code: string }) {
	return (
		<span aria-hidden className="ln-caption-glyph">
			{code}
		</span>
	);
}

/** The window's edges and corners, corners last so they win. */
const EDGES = [
	["North", "inset-x-0 top-0 h-1 cursor-ns-resize"],
	["South", "inset-x-0 bottom-0 h-1.5 cursor-ns-resize"],
	["West", "inset-y-0 left-0 w-1.5 cursor-ew-resize"],
	["East", "inset-y-0 right-0 w-1.5 cursor-ew-resize"],
	["NorthWest", "top-0 left-0 size-2.5 cursor-nwse-resize"],
	["NorthEast", "top-0 right-0 size-2.5 cursor-nesw-resize"],
	["SouthWest", "bottom-0 left-0 size-2.5 cursor-nesw-resize"],
	["SouthEast", "right-0 bottom-0 size-2.5 cursor-nwse-resize"],
] as const;

function ResizeEdges() {
	return EDGES.map(([edge, place]) => (
		<div
			aria-hidden="true"
			className={cn("fixed z-[60]", place)}
			data-resize-edge={edge}
			key={edge}
			onPointerDown={(event) => {
				if (event.button === 0) {
					event.preventDefault();
					appWindow().then((win) => win?.startResizeDragging(edge));
				}
			}}
		/>
	));
}

/** Windows 11's snap layouts after a hover on Maximise; cancelled on leave. */
function useSnapHover() {
	const timer = useRef<number | undefined>(undefined);
	const cancel = () => {
		window.clearTimeout(timer.current);
		timer.current = undefined;
	};
	useEffect(() => () => window.clearTimeout(timer.current), []);
	const start = () => {
		cancel();
		timer.current = window.setTimeout(() => {
			timer.current = undefined;
			call("snap_layouts").catch(() => {
				// Optional: the button still maximises.
			});
		}, SNAP_HOVER_MS);
	};
	return { cancel, start };
}

export function TitleBar() {
	const { focused, maximized, setMaximized } = useWindowState();
	const snap = useSnapHover();
	const run = (action: (win: AppWindow) => Promise<void>) => {
		appWindow().then((win) => (win ? action(win) : undefined));
	};
	return (
		<div
			className="absolute inset-x-0 top-0 z-30 flex h-(--ln-caption) items-stretch"
			data-slot="window-caption"
			data-tauri-drag-region
			data-window-focused={focused}
		>
			{maximized ? null : <ResizeEdges />}
			<div className="flex-1" data-tauri-drag-region />
			<button
				aria-label="Minimise"
				className="ln-caption-btn"
				onClick={() => run((win) => win.minimize())}
				type="button"
			>
				<Glyph code={GLYPH.minimize} />
			</button>
			<button
				aria-label={maximized ? "Restore" : "Maximise"}
				className="ln-caption-btn"
				onClick={() => {
					snap.cancel();
					if (isTauri()) {
						run((win) => win.toggleMaximize());
					} else {
						setMaximized((value) => !value);
					}
				}}
				onPointerEnter={snap.start}
				onPointerLeave={snap.cancel}
				type="button"
			>
				<Glyph code={maximized ? GLYPH.restore : GLYPH.maximize} />
			</button>
			<button
				aria-label="Close"
				className="ln-caption-btn ln-caption-close"
				onClick={() => run((win) => win.close())}
				type="button"
			>
				<Glyph code={GLYPH.close} />
			</button>
		</div>
	);
}
