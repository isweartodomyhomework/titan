import type { FlairKind } from "@hype/contracts/flair-catalog";
import type { WardrobeKind } from "@hype/contracts/wardrobe-catalog";

export type LookSlot =
	| { kind: FlairKind; source: "flair" }
	| { kind: WardrobeKind; source: "wardrobe" };

const flair = (kind: FlairKind): LookSlot => ({ kind, source: "flair" });
const wardrobe = (kind: WardrobeKind): LookSlot => ({
	kind,
	source: "wardrobe",
});

/** Slot groups, like the loadout's own (Primary, Cosmetics, ...). */
export const LOOK_GROUPS: { slots: LookSlot[]; title: string }[] = [
	{
		slots: [
			flair("hat"),
			flair("frame"),
			flair("backdrop"),
			wardrobe("unusual"),
			wardrobe("stance"),
			wardrobe("avatar"),
			wardrobe("taunt"),
		],
		title: "Avatar",
	},
	{ slots: [flair("nameStyle"), flair("nameplate")], title: "Site name" },
	{ slots: [flair("banner"), flair("effect")], title: "Profile page" },
];

const SLOT_LABEL: Record<FlairKind | WardrobeKind, string> = {
	avatar: "Animated avatar",
	backdrop: "Backdrop",
	badge: "Medal",
	banner: "Banner",
	effect: "Profile effect",
	frame: "Frame",
	hat: "Hat",
	nameStyle: "Name style",
	nameplate: "Nameplate",
	stance: "Stance",
	taunt: "Taunt",
	unusual: "Unusual effect",
};

export const slotLabel = (slot: LookSlot): string => SLOT_LABEL[slot.kind];

/** The Loadout's avatar picker is open while the address has `?avatar=choose`. */
export const AVATAR_PICKER_PARAM = "avatar";
export const AVATAR_PICKER_VALUE = "choose";
/** Where the profile and settings send a player to change their avatar (#434). */
export const AVATAR_PICKER_HREF = `/loadout?tab=site&${AVATAR_PICKER_PARAM}=${AVATAR_PICKER_VALUE}`;
