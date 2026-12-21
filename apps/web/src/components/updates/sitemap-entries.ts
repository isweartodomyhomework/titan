// Sitemap lines of every update entry (GET /api/updates/sitemap), for
// /sitemap/updates.xml. A failed read throws: the sitemap routes answer 503
// so crawlers retry later instead of reading a list with the entries gone.
import type { UpdatesSitemap } from "@hype/contracts/updates";
import { apiGetPublic } from "@/lib/api";
import type { SitemapUrl } from "@/lib/seo-sitemap";

export async function updatesSitemap(base: string): Promise<SitemapUrl[]> {
	const { items } = await apiGetPublic<UpdatesSitemap>("/api/updates/sitemap");
	return items.map((item) => ({
		lastModified: item.lastModified,
		loc: `${base}${item.href}`,
	}));
}
