import { cn } from "cn";
import {
	CrosshairIcon,
	DownloadIcon,
	FolderOpenIcon,
	HomeIcon,
	MessagesSquareIcon,
	NewspaperIcon,
	ServerIcon,
	SettingsIcon,
	UserIcon,
} from "lucide-react";

import { useCustomising } from "../lib/nav-layout-store";
import { SIDEBAR_RAIL } from "../lib/sidebar-width";
import { isTauri } from "../lib/tauri";
import type { CaptionMode } from "../lib/types";
import { useResizableSidebar } from "../lib/use-resizable-sidebar";
import { TitanMark } from "./logo";
import { PlayButton } from "./play-button";
import { SidebarAccount } from "./sidebar-account";
import { SidebarNav } from "./sidebar-nav";
import { SidebarResizeHandle } from "./sidebar-resize-handle";

export const PAGES = [
	{ icon: HomeIcon, id: "home", label: "Home" },
	{ icon: NewspaperIcon, id: "feed", label: "Feed" },
	{ icon: DownloadIcon, id: "downloads", label: "Downloads" },
	{ icon: CrosshairIcon, id: "huds", label: "HUDs" },
	{ icon: FolderOpenIcon, id: "custom", label: "Installations" },
	{ icon: ServerIcon, id: "servers", label: "Servers" },
	{ icon: MessagesSquareIcon, id: "chat", label: "Chat" },
	{ icon: UserIcon, id: "account", label: "Account" },
	{ icon: SettingsIcon, id: "settings", label: "Settings" },
] as const;
/** `site`: any other titan.tf page (`site/u/<steamId>`), not in the list. */
export type PageId = (typeof PAGES)[number]["id"] | "site";

export const isPage = (id: string): id is PageId =>
	id === "site" || PAGES.some((p) => p.id === id);

const SIDEBAR_ID = "app-sidebar";

/**
 * Sidebar top padding per caption mode: the Windows 11 caption already gives
 * the air, macOS leaves 44 px for the traffic lights.
 */
const SIDEBAR_TOP: Record<CaptionMode, string> = {
	custom: "pt-6",
	native: "pt-6",
	overlay: "pt-11",
	tinted: "pt-2",
};

/**
 * The left rail: brand, navigation, PLAY and the account.
 * Resizable by its right edge; under 14.5rem (232 px, its narrow end) the
 * play block tightens so every label still fits on one line. In a window
 * under 768 px it is a rail of icons with their names as tooltips (#736),
 * full width again while the player arranges it.
 */
export function Sidebar({
	caption,
	onNavigate,
	page,
}: {
	caption: CaptionMode;
	onNavigate: (id: string) => void;
	page: PageId;
}) {
	const sidebar = useResizableSidebar();
	const customising = useCustomising();
	const rail = sidebar.rail && !customising;
	return (
		<aside
			aria-label="Sidebar"
			className="@container relative flex shrink-0 flex-col"
			data-rail={rail || undefined}
			id={SIDEBAR_ID}
			style={{ width: rail ? SIDEBAR_RAIL : sidebar.width }}
		>
			<div
				className={cn(
					"flex items-center gap-2.5 pb-5 [&_*]:pointer-events-none",
					rail ? "justify-center px-3" : "px-5",
					SIDEBAR_TOP[caption]
				)}
				data-tauri-drag-region
			>
				<TitanMark className="h-9" small />
				{rail ? null : (
					<div className="leading-none">
						<div className="font-display font-extrabold text-[15px] uppercase tracking-tight">
							titan
						</div>
						<div className="mt-1 font-semibold text-[10px] text-muted-foreground uppercase tracking-[0.14em]">
							Launcher
						</div>
					</div>
				)}
			</div>
			<SidebarNav current={page} items={PAGES} onGo={onNavigate} rail={rail} />
			<div
				className={cn("space-y-3 p-4", rail ? "px-3" : "@max-[14.5rem]:px-3")}
			>
				<PlayButton rail={rail} />
				<SidebarAccount
					onOpenAccount={() => onNavigate("account")}
					onOpenSettings={() => onNavigate("settings")}
					rail={rail}
				/>
				{import.meta.env.DEV && !isTauri() && !rail ? (
					<p className="truncate px-1 text-[11px] text-muted-foreground">
						Browser preview · mocked backend
					</p>
				) : null}
			</div>
			{rail ? null : (
				<SidebarResizeHandle controls={SIDEBAR_ID} sidebar={sidebar} />
			)}
		</aside>
	);
}
