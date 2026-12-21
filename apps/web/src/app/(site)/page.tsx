import type { Metadata } from "next";

import { Landing } from "@/components/landing/landing";
import { SITE_LANDING_READS } from "@/components/landing/site-reads";
import { JsonLd } from "@/components/seo/json-ld";
import { ActivityFeedChunk } from "@/components/social/feed-chunk";
import { Timeline } from "@/components/social/timeline";
import { TitanBirthdaySlot } from "@/components/titan-birthday/titan-birthday-slot";
import { getFeatureFlags } from "@/lib/feature-flags";
import { HOME_TITLE, pageMetadata } from "@/lib/seo";
import { HOME_DESCRIPTION, siteJsonLd } from "@/lib/seo-site";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description: HOME_DESCRIPTION,
	path: "/",
	title: { absolute: HOME_TITLE },
});

/**
 * Home: the timeline when signed in, the landing page for everyone else.
 * Signed-in players reach the landing at /about. The Organization and
 * WebSite JSON-LD is on both, and so is Titan's birthday banner (10 to 16
 * November from 2027; `?titan-birthday=2027` previews it).
 */
export default async function HomePage({
	searchParams,
}: {
	searchParams: Promise<{ tab?: string | string[] }>;
}) {
	const me = await getMe();
	const now = Date.now();
	if (me) {
		return (
			<>
				<JsonLd data={siteJsonLd()} />
				<TitanBirthdaySlot now={now} signedIn />
				<Timeline
					Feed={ActivityFeedChunk}
					tab={(await searchParams).tab}
					variant="home"
				/>
			</>
		);
	}
	const flags = await getFeatureFlags();
	return (
		<>
			<JsonLd data={siteJsonLd()} />
			<TitanBirthdaySlot now={now} signedIn={false} />
			<Landing arcade={flags.arcade} reads={SITE_LANDING_READS} />
		</>
	);
}
