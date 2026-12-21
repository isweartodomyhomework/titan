// /sitemap/<name>.xml: one file of the sitemap index (app/sitemap.xml): the
// section pages, the docs, the updates hub or one page of an API listing.
// A name the index does not list is not found.
import { parseSitemapFile, renderUrlset } from "@/lib/seo-sitemap";
import { fileUrls, loadSitemap } from "@/lib/seo-sitemap-data";
import { unavailable, xmlResponse } from "@/lib/seo-sitemap-response";

export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ name: string }> }
) {
	const target = parseSitemapFile((await params).name);
	if (!target) {
		return new Response("Not found", { status: 404 });
	}
	try {
		const urls = await fileUrls(await loadSitemap(), target);
		return urls
			? xmlResponse(renderUrlset(urls))
			: new Response("Not found", { status: 404 });
	} catch (error) {
		return unavailable(error);
	}
}
