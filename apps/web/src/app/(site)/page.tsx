import type { Metadata } from "next";

import { Landing } from "@/components/landing/landing";
import { SITE_LANDING_READS } from "@/components/landing/site-reads";
import { Timeline } from "@/components/social/timeline";
import { getFeatureFlags } from "@/lib/feature-flags";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { title: { absolute: "titan.tf" } };

/**
 * Home: the timeline when signed in, the landing page for everyone else.
 * Signed-in players reach the landing at /about.
 */
export default async function HomePage({
	searchParams,
}: {
	searchParams: Promise<{ tab?: string | string[] }>;
}) {
	const me = await getMe();
	if (me) {
		return <Timeline tab={(await searchParams).tab} variant="home" />;
	}
	const flags = await getFeatureFlags();
	return <Landing arcade={flags.arcade} reads={SITE_LANDING_READS} />;
}
