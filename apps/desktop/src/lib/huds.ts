// The HUDs this PC has (src-tauri/src/custom/huds.rs), and the words of the
// window before one moves (components/hud-window.tsx).
import { formatBytes } from "./format";

export interface Hud {
	/** In `tf/custom`; false: parked in `tf/custom_disabled`. */
	enabled: boolean;
	fileCount: number;
	/** The folder or file it has there. */
	name: string;
	/** Its key in Downloads, when it was installed from there. */
	pack: string | null;
	size: number;
}

/** Part of `Commands` in types.ts. */
export interface HudCommands {
	/** In the order TF2 loads them, then the parked ones. */
	list_huds: { args: undefined; result: Hud[] };
	/** The entries an install of this mod, or turning it on, turns off. */
	list_mod_conflicts: { args: { key: string }; result: string[] };
	park_hud: { args: { name: string }; result: null };
	/** One HUD as a zip that unpacks into `tf/custom`. */
	save_hud_file: {
		args: { dest: string; enabled: boolean; name: string };
		result: null;
	};
	/** What Steam says; null when it doesn't (macOS, no Steam). */
	tf2_running: { args: undefined; result: boolean | null };
	/** Parks every other HUD that is on. `enabled`: where this one is now. */
	use_hud: { args: { enabled: boolean; name: string }; result: string[] };
}

const VPK = /(?:_dir)?\.vpk$/iu;

/** What to call a HUD: its name in Downloads, else its folder or file. */
export function hudName(
	{ name, pack }: Pick<Hud, "name" | "pack">,
	packs: readonly { key: string; name: string }[]
): string {
	return packs.find((p) => p.key === pack)?.name ?? name.replace(VPK, "");
}

export const hudSource = ({ pack, size }: Hud) =>
	`${pack ? "From Downloads" : "Found in your custom folder"} · ${formatBytes(size)}`;

/** TF2 reads `tf/custom` by name, so the first enabled HUD is in use. */
export function splitHuds(huds: readonly Hud[]) {
	const [inUse = null, ...alsoOn] = huds.filter((h) => h.enabled);
	return { alsoOn, inUse, parked: huds.filter((h) => !h.enabled) };
}

export interface PlanCheck {
	text: string;
	title: string;
	tone: "info" | "ok" | "stop" | "swap";
}

export interface HudPlan {
	about: string;
	/** The button. */
	action: string;
	/** After the first one, which says whether TF2 is running. */
	checks: PlanCheck[];
	/** It can't be taken back. */
	danger?: boolean;
	/** TF2 doesn't have it loaded, so it may be open. */
	parked?: boolean;
	run: () => void;
	title: string;
}

/** `entry`: the folder or file it has in `tf/custom`. */
export const goesIn = (entry: string): PlanCheck => ({
	text: `As ${entry}. Nothing else in TF2 is touched.`,
	title: "Goes into TF2's custom folder",
	tone: "ok",
});

/** The ones that make room, by name. */
export function makesRoom(
	names: readonly string[],
	text = "It gets parked, not deleted. Switch back any time in HUDs."
): PlanCheck[] {
	return names.length === 0
		? []
		: [
				{
					text,
					title: `${names.join(", ")} ${names.length > 1 ? "are" : "is"} in use now`,
					tone: "swap",
				},
			];
}
