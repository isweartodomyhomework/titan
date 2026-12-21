import type { MetadataRoute } from "next";

import { ENV } from "@/env";
import { ROBOTS_DISALLOW } from "@/lib/seo-robots";

const TRAILING_SLASH = /\/$/;

export default function robots(): MetadataRoute.Robots {
	const base = ENV.NEXT_PUBLIC_APP_URL.replace(TRAILING_SLASH, "");
	return {
		rules: {
			allow: "/",
			disallow: [...ROBOTS_DISALLOW],
			userAgent: "*",
		},
		// The sitemap index: sections, docs, updates and every public detail page.
		sitemap: `${base}/sitemap.xml`,
	};
}
