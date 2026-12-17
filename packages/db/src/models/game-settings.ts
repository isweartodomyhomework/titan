// The player settings the game servers use (`Profile.gameSettings`), kept out of
// core.ts (that file is on the file-length list and may only shrink). The list
// of settings with limits and labels is `@hype/contracts/player-settings`; a key
// missing here is dropped by Mongoose without an error.
import { Schema } from "mongoose";

export const gameSettingsSchema = new Schema(
	{
		autoConvert: { default: false, type: Boolean }, // autoconvert
		botChat: { default: true, type: Boolean }, // botchat
		challengeNotifications: { default: true, type: Boolean }, // challengenotifications
		chatBubbles: { default: true, type: Boolean }, // (new) other players' chat bubbles shown
		chatPrefix: { default: "", type: String }, // chatprefix (legacy code referenced a non-existent column; kept for the game plugin)
		connectNotifications: { default: true, type: Boolean }, // connectnotifications
		dropGems: { default: 1, type: Number }, // dropgems
		dropLucky: { default: 1, type: Number }, // droplucky
		dropXp: { default: 1, type: Number }, // dropxp
		globalChat: { default: true, type: Boolean }, // globalchat
		helpMenu: { default: true, type: Boolean }, // helpmenu
		hideChat: { default: false, type: Boolean }, // hidechat
		hideEffects: { default: false, type: Boolean }, // hideeffects
		installed: { default: false, type: Boolean }, // installed (game sounds/content installed)
		itemNotifications: { default: true, type: Boolean }, // itemnotifications
		jobProgress: { default: true, type: Boolean }, // jobprogress
		jobStats: { default: true, type: Boolean }, // jobstats
		levelHud: { default: 1, type: Number }, // levelhud
		levelHudAnimation: { default: 1, type: Number }, // levelhudanimation
		levelHudPercent: { default: false, type: Boolean }, // levelhudpercent
		levelTiers: { default: 1, type: Number }, // leveltiers
		levelUpNotifications: { default: 1, type: Number }, // levelupnotifications
		loadoutPreset: { default: 0, type: Number }, // loadout_preset
		logo: { default: true, type: Boolean }, // logo
		missionProgress: { default: true, type: Boolean }, // missionprogress
		missionStats: { default: true, type: Boolean }, // missionstats
		missions: { default: true, type: Boolean }, // missions
		mute: { default: false, type: Boolean }, // mute
		pyroVision: { default: false, type: Boolean }, // pyrovision
		questNotifications: { default: true, type: Boolean }, // questnotifications
		radioVolume: { default: 100, max: 100, min: 10, type: Number }, // (new) `!radio` music volume in percent
		reanimators: { default: 1, type: Number }, // reanimators
		reloadConsumable: { default: false, type: Boolean }, // reloadconsumable
		roundNotifications: { default: true, type: Boolean }, // roundnotifications
		shortChatPrefix: { default: false, type: Boolean }, // shortchatprefix
		snow: { default: true, type: Boolean }, // snow
		spectators: { default: 1, type: Number }, // spectators
		supplyFaucets: { default: true, type: Boolean }, // supplyfaucets
		syncNotifications: { default: true, type: Boolean }, // syncnotifications
		tankNotifications: { default: true, type: Boolean }, // tanknotifications
		targetHud: { default: true, type: Boolean }, // targethud
		targetHudColor: { default: "", type: String }, // targethudcolor
		targetHudSpawn: { default: true, type: Boolean }, // targethudspawn
		thirdPerson: { default: false, type: Boolean }, // thirdperson
		tips: { default: true, type: Boolean }, // tips
		unreadNotifications: { default: true, type: Boolean }, // unreadnotifications
		voiceChat: { default: true, type: Boolean }, // (new) teammates' voice commands in chat
		volume: { default: 100, max: 100, min: 0, type: Number }, // volume (legacy DECIMAL 0.0–1.0 → integer percent 0–100)
		waveNotifications: { default: true, type: Boolean }, // wavenotifications
	},
	{ _id: false }
);
