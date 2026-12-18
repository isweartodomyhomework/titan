/**
 * The sidebar's page list (issue #569): in the player's order with hidden
 * items left out, and a right-click menu per item (Hide, Move up, Move down,
 * Customise sidebar). Customise mode itself is sidebar-customise.tsx.
 * A main tab's pages (Community: Stats, Chat, Maps, Events, #742) show
 * under it while it or one of them is open; they move and hide with it.
 */
import { cn } from "cn";

import { navMenuItems } from "../lib/element-menus";
import { moveBy, sectionItems, setHidden } from "../lib/nav-layout";
import {
	saveNavLayout,
	setCustomising,
	sidebarDefaults,
	useCustomising,
	useNavLayout,
} from "../lib/nav-layout-store";
import { activeNav, type NavItem } from "../lib/sidebar-items";
import { openSitePage } from "../lib/site-pages";
import { menuKeys, useContextMenu } from "./context-menu";
import { SidebarCustomise } from "./sidebar-customise";

export type { NavItem } from "../lib/sidebar-items";

const ROW =
	"ln-nav-row flex min-w-0 shrink-0 items-center gap-3 rounded-full text-left transition-colors";
const IDLE =
	"text-muted-foreground hover:bg-foreground/[0.04] hover:text-foreground";
const LIT = "bg-foreground/[0.06] font-semibold text-foreground";

/** A page under a main tab: a step in and a size down from the list. */
function ChildRow({
	item,
	lit,
	onGo,
	rail,
}: {
	item: NavItem;
	lit: boolean;
	onGo: () => void;
	rail: boolean;
}) {
	return (
		<button
			aria-current={lit ? "page" : undefined}
			className={cn(
				ROW,
				"h-9 text-sm",
				rail ? "w-11 justify-center" : "ml-4 px-4",
				lit ? LIT : IDLE
			)}
			data-tip-side={rail ? "right" : undefined}
			onClick={onGo}
			title={rail ? item.label : undefined}
			type="button"
		>
			<item.icon className="size-4 shrink-0" />
			<span className={rail ? "sr-only" : "truncate"}>{item.label}</span>
		</button>
	);
}

export function SidebarNav({
	current,
	items,
	onGo,
	rail = false,
}: {
	/** The address: `home`, `chat`, `site/leaderboards/seasons`. */
	current: string;
	items: readonly NavItem[];
	onGo: (id: string) => void;
	/** Icons only (a narrow window, #736): the name is the tooltip. */
	rail?: boolean;
}) {
	const layout = useNavLayout();
	const customising = useCustomising();
	const menuFor = useContextMenu();
	const active = activeNav(items, current);
	// The open item can't be hidden while it is open.
	const open = active.top ?? current;
	if (customising) {
		return <SidebarCustomise current={open} items={items} />;
	}

	const defaults = sidebarDefaults(items.map((item) => item.id));
	const byId = new Map(items.map((item) => [item.id, item]));
	const shown = sectionItems(defaults, layout, open).filter(
		(item) => !item.hidden
	);
	const move = (id: string, delta: -1 | 1) => {
		const next = moveBy(layout, defaults, id, delta, open);
		if (next && next !== layout) {
			saveNavLayout(next);
		}
	};
	const go = (item: NavItem) =>
		item.site ? openSitePage(item.site) : onGo(item.id);

	return (
		<nav
			aria-label="Pages"
			className={cn(
				"flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3",
				rail && "items-center"
			)}
		>
			{shown.map((item, at) => {
				const nav = byId.get(item.id);
				if (!nav) {
					return null;
				}
				const menuItems = () =>
					navMenuItems(
						{ at, count: shown.length, locked: item.locked },
						{
							customise: () => setCustomising(true),
							hide: () =>
								saveNavLayout(setHidden(layout, defaults, item.id, true, open)),
							move: (delta) => move(item.id, delta),
						}
					);
				const isOpen = active.top === item.id;
				const here = isOpen && !active.child;
				return (
					<div className="contents" key={item.id}>
						<button
							aria-current={here ? "page" : undefined}
							className={cn(
								ROW,
								"h-10 text-[15px]",
								rail ? "w-11 justify-center" : "px-4",
								here ? LIT : IDLE,
								isOpen && !here && "text-foreground"
							)}
							data-tip-side={rail ? "right" : undefined}
							onClick={() => go(nav)}
							onContextMenu={menuFor(menuItems, nav.label)}
							onKeyDown={menuKeys(menuItems)}
							title={rail ? nav.label : undefined}
							type="button"
						>
							<nav.icon className="size-[18px] shrink-0" />
							<span className={rail ? "sr-only" : "truncate"}>{nav.label}</span>
						</button>
						{isOpen && nav.children
							? nav.children.map((child) => (
									<ChildRow
										item={child}
										key={child.id}
										lit={active.child === child.id}
										onGo={() => go(child)}
										rail={rail}
									/>
								))
							: null}
					</div>
				);
			})}
		</nav>
	);
}
