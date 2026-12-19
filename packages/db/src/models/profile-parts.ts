// Small Profile sub-documents kept out of core.ts (that file is on the
// file-length list and may only shrink).
import { Schema } from "mongoose";

/** Weekly playtime reward flags, reset by the `reset-weekly-rewards` job. */
export const weeklySchema = new Schema(
	{
		h5: { default: 0, type: Number }, // weekly_5h
		h15: { default: 0, type: Number }, // weekly_15h
		h30: { default: 0, type: Number }, // weekly_30h
	},
	{ _id: false }
);

/**
 * Player birthday (new, opt in from Settings): day and month only, never the
 * year, so no age is stored. Absent until the player saves one. Removing it
 * sets `month` and `day` to null but keeps `lockedUntil`, so remove and re-add
 * cannot skip the change limit. Only `apps/server/src/services/core/birthday.ts`
 * writes it.
 */
export const birthdaySchema = new Schema(
	{
		day: { max: 31, min: 1, type: Number },
		/** No new value can be saved before this (after the edit grace below). */
		lockedUntil: { type: Date },
		month: { max: 12, min: 1, type: Number },
		/** When the current value was first saved; edits are free for a short grace after it. */
		setAt: { type: Date },
	},
	{ _id: false }
);

/**
 * Rebirth (#675), absent until the first one. The level people see is the
 * level of `score - spentXp`; `score` itself never drops. Only
 * `apps/server/src/services/rebirth/rebirth.ts` writes it.
 */
export const rebirthSchema = new Schema(
	{
		at: { required: true, type: Date }, // the last one
		count: { min: 1, required: true, type: Number },
		spentXp: { min: 0, required: true, type: Number },
	},
	{ _id: false }
);

/**
 * Launcher choices that follow the account (`@hype/contracts/player-settings`).
 * No defaults: an absent field means the player never chose, so a launcher can
 * bring in the choice it kept on the PC before.
 */
export const launcherSettingsSchema = new Schema(
	{
		autoUpdateContent: { type: Boolean },
		launchOptions: { maxlength: 512, type: String },
	},
	{ _id: false }
);

/** Site settings (legacy `user` columns; `openGifts` is new). */
export const siteSettingsSchema = new Schema(
	{
		dark: { default: 0, type: Number }, // dark (0 Default, 1 Dark, 2 Light, 3 Lights Out, 4 Classic Titan, 5 Navy)
		darkSidebar: { default: false, type: Boolean }, // dark_sidebar
		fullWidth: { default: false, type: Boolean }, // (new) "Full width" look; replaced boxed (9 Dec 2026)
		intensity: { default: 600, type: Number }, // intensity (100–800, default 600)
		inverseNavbar: { default: false, type: Boolean }, // inverse_navbar
		navbar: { default: "grey", type: String }, // navbar (colour name)
		openGifts: { default: false, type: Boolean }, // new: gift-only trade offers need no trade URL
		privateInventory: { default: false, type: Boolean }, // private_inventory
		privateProfile: { default: false, type: Boolean }, // private
		setupCompleted: { default: false, type: Boolean }, // returning (setup.php sets 1)
		theme: { default: "grey", type: String }, // theme (colour name)
		timezone: { default: "", type: String }, // timezone
		walletLeather: { default: 0, type: Number }, // (new) wallet leather, 0 Onyx 1 Saddle 2 Oxblood 3 Sage (#968)
	},
	{ _id: false }
);
