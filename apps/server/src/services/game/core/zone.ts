// The player's own time zone on our game servers (#960). Times stay unix
// seconds (UTC) everywhere; SourcePawn has no zone database, so the `profile`
// section carries the zone's offset from UTC and its short name, and the
// plugins add `offsetSeconds` only to show a time (`!today`, `!inbox`, jobs,
// events). Labels match the website and the launcher: "SGT", "EDT", else
// "UTC+5:45".

export interface GameZone {
	/** Short name right now: "SGT", "CET", "EDT", else "UTC+5:45". */
	label: string;
	/** IANA zone ("Asia/Singapore"); "UTC" when the player has none. */
	name: string;
	/** Seconds ahead of UTC right now: 28800 in Singapore, -14400 in New York in summer. */
	offsetSeconds: number;
	/** False when the player never picked a zone (or saved one this runtime does not know): then it is UTC. */
	set: boolean;
}

const MINUTE = 60_000;

// English locales that name their own zones the way players know them ("SGT",
// "AEST", "IST", "BST"); en-US alone names American zones only.
const NAMING = [
	"en-US",
	"en-GB",
	"en-SG",
	"en-AU",
	"en-NZ",
	"en-IN",
	"en-IE",
	"en-CA",
	"en-ZA",
] as const;
const ABBREVIATION = /^[A-Z]{2,5}$/u;

const offsetFormats = new Map<string, Intl.DateTimeFormat | null>();
const nameFormats = new Map<string, Intl.DateTimeFormat>();

function offsetFormat(zone: string): Intl.DateTimeFormat | null {
	let format = offsetFormats.get(zone);
	if (format === undefined) {
		try {
			format = new Intl.DateTimeFormat("en-US", {
				day: "numeric",
				hour: "numeric",
				hourCycle: "h23",
				minute: "numeric",
				month: "numeric",
				second: "numeric",
				timeZone: zone,
				year: "numeric",
			});
		} catch {
			format = null;
		}
		offsetFormats.set(zone, format);
	}
	return format;
}

/** Whether `zone` is an IANA zone this runtime knows. */
export function isKnownZone(zone: unknown): zone is string {
	return (
		typeof zone === "string" &&
		zone.trim() !== "" &&
		offsetFormat(zone) !== null
	);
}

/** Minutes `zone` is ahead of UTC at `ms` (480 in Singapore). */
export function zoneOffsetMinutes(zone: string, ms: number): number {
	const format = offsetFormat(zone);
	if (!format) {
		return 0;
	}
	const parts = format.formatToParts(ms);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((p) => p.type === type)?.value ?? 0);
	const wall = Date.UTC(
		part("year"),
		part("month") - 1,
		part("day"),
		part("hour") % 24,
		part("minute"),
		part("second")
	);
	return Math.round((wall - Math.floor(ms / 1000) * 1000) / MINUTE);
}

/** "UTC+8", "UTC-3:30", or "UTC" for an offset in minutes. */
export function offsetLabel(minutes: number): string {
	if (minutes === 0) {
		return "UTC";
	}
	const sign = minutes > 0 ? "+" : "-";
	const hours = Math.floor(Math.abs(minutes) / 60);
	const rest = Math.abs(minutes) % 60;
	const tail = rest > 0 ? `:${String(rest).padStart(2, "0")}` : "";
	return `UTC${sign}${hours}${tail}`;
}

function shortName(locale: string, zone: string, ms: number): string | null {
	const key = `${locale}|${zone}`;
	let format = nameFormats.get(key);
	if (!format) {
		format = new Intl.DateTimeFormat(locale, {
			timeZone: zone,
			timeZoneName: "short",
		});
		nameFormats.set(key, format);
	}
	const name = format
		.formatToParts(ms)
		.find((p) => p.type === "timeZoneName")?.value;
	return name && ABBREVIATION.test(name) ? name : null;
}

/** The zone's short name at `ms`: "SGT", "EDT", else the offset ("UTC+5:45"). */
export function zoneShortLabel(zone: string, ms: number): string {
	if (!isKnownZone(zone)) {
		return "UTC";
	}
	for (const locale of NAMING) {
		const name = shortName(locale, zone, ms);
		if (name) {
			return name;
		}
	}
	return offsetLabel(zoneOffsetMinutes(zone, ms));
}

/** The `profile.zone` block for a player's saved `settings.timezone`. */
export function gameZone(
	timezone: string | null | undefined,
	at: Date = new Date()
): GameZone {
	const ms = at.getTime();
	if (!isKnownZone(timezone)) {
		return { label: "UTC", name: "UTC", offsetSeconds: 0, set: false };
	}
	return {
		label: zoneShortLabel(timezone, ms),
		name: timezone,
		offsetSeconds: zoneOffsetMinutes(timezone, ms) * 60,
		set: true,
	};
}
