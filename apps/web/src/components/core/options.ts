// Option lists shared by the account pages. The player settings themselves
// come from `@hype/contracts/player-settings`.

export interface Option {
	/** Shown, but cannot be picked: `note` says why. */
	disabled?: boolean;
	label: string;
	note?: string;
	value: number | string;
}

export const NOTIFICATION_FILTERS = {
	from: [
		["activity", "Activity"],
		["forum", "Forum"],
		["support", "Support"],
		["system", "System"],
		["team", "Team"],
		["market", "Market"],
		["trading", "Trading"],
		["casino", "Arcade"],
		["store", "Store"],
		["items", "Items"],
	] as const,
	years: [
		2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015,
	],
};

/** Notification centre page size (server first page and client pages). */
export const NOTIFICATIONS_PAGE_SIZE = 50;
