// Date helpers shared by the sitemap listings.

/** The latest of the given dates, or null when none is set. */
export function newestDate(
	...dates: readonly (Date | null | undefined)[]
): Date | null {
	let newest: Date | null = null;
	for (const date of dates) {
		if (
			date instanceof Date &&
			!Number.isNaN(date.getTime()) &&
			(!newest || date > newest)
		) {
			newest = date;
		}
	}
	return newest;
}
