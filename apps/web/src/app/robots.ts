import type { MetadataRoute } from "next";

import { ENV } from "@/env";
import { robotsFor } from "@/lib/seo-robots";

export default function robots(): MetadataRoute.Robots {
	return robotsFor(ENV.NEXT_PUBLIC_APP_URL);
}
