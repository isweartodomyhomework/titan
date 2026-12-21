// Responses of the sitemap routes: the XML, cached like the listings it is
// built from, or a 503 crawlers retry when the API cannot answer.

/** Seconds a sitemap file may be reused (the API listings' own cache). */
export const SITEMAP_CACHE_SECONDS = 600;

export const xmlResponse = (xml: string) =>
	new Response(xml, {
		headers: {
			"cache-control": `public, max-age=${SITEMAP_CACHE_SECONDS}, stale-while-revalidate=60`,
			"content-type": "application/xml; charset=utf-8",
		},
	});

export function unavailable(error: unknown): Response {
	console.error("[sitemap] not available:", error);
	return new Response("The sitemap is not available right now.", {
		headers: {
			"content-type": "text/plain; charset=utf-8",
			"retry-after": "60",
		},
		status: 503,
	});
}
