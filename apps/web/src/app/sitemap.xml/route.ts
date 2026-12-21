// /sitemap.xml: the sitemap index. It lists the section pages, the docs, the
// updates hub and every page of the API's listings (profiles-1, profiles-2,
// ..., at most 10,000 URLs each) under /sitemap/<name>.xml, each with the
// newest change of its URLs (lib/seo-sitemap.ts).
import { renderIndex } from "@/lib/seo-sitemap";
import { indexFiles, loadSitemap } from "@/lib/seo-sitemap-data";
import { unavailable, xmlResponse } from "@/lib/seo-sitemap-response";

export async function GET() {
	try {
		const state = await loadSitemap();
		return xmlResponse(renderIndex(state.base, indexFiles(state)));
	} catch (error) {
		return unavailable(error);
	}
}
