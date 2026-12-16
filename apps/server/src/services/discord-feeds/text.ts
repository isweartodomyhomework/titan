// User text for Discord messages.

const DISCORD_MARKDOWN = /[\\*_~|>#[\]()`<]/g;
const URL_SCHEME = /([a-z][a-z0-9+.-]*):(?=\/\/)/gi;
const LINE_BREAKS = /\s*[\r\n]+\s*/g;
const TRAILING_BACKSLASHES = /\\+$/;

/**
 * User text for a Discord message: one line (no headers, quotes or lists),
 * every Markdown character escaped (no bold, masked links, code, spoilers,
 * custom emoji or timestamps) and links defanged (a zero-width space after
 * `scheme:`), so nothing renders as a clickable link under the site webhook's name.
 */
export function escapeDiscordText(text: string): string {
	return text
		.replace(LINE_BREAKS, " ")
		.trim()
		.replace(URL_SCHEME, "$1:​")
		.replace(DISCORD_MARKDOWN, (ch) => `\\${ch}`);
}

/** Escaped user text cut to `max` characters without leaving a dangling escape. */
export function truncateEscaped(escaped: string, max: number): string {
	if (escaped.length <= max) {
		return escaped;
	}
	const cut = escaped.slice(0, max - 1);
	const trailing = cut.length - cut.replace(TRAILING_BACKSLASHES, "").length;
	return `${trailing % 2 === 1 ? cut.slice(0, -1) : cut}…`;
}

/** Escaped and cut in one go. */
export const discordText = (text: string, max: number): string =>
	truncateEscaped(escapeDiscordText(text), max);
