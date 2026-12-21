import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";

import { MaWeaponBansSection } from "@/components/servers/ma-weapon-bans";
import {
	ServerDetail,
	type ServerDetailResponse,
} from "@/components/servers/server-detail";
import { ServersPage } from "@/components/servers/servers-page";
import {
	REGION_SLUGS,
	regionPlace,
	serverName,
} from "@/components/servers/utils";
import { BackLink } from "@/components/site/back-link";
import { PageContainer } from "@/components/site/page-header";
import { apiGetOrNull } from "@/lib/api";
import { runsMachineAttacks } from "@/lib/ma-weapon-bans";
import { pageMetadata } from "@/lib/seo";

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Request-cached so generateMetadata and the page share one read. */
const loadServer = cache((id: string) =>
	OBJECT_ID.test(id)
		? apiGetOrNull<ServerDetailResponse>(`/api/servers/${id}`)
		: Promise.resolve(null)
);

export async function generateMetadata({
	params,
}: {
	params: Promise<{ slug: string }>;
}): Promise<Metadata> {
	const { slug } = await params;
	if (!REGION_SLUGS.has(slug)) {
		const detail = await loadServer(slug);
		if (!detail) {
			return { title: "Server not found" };
		}
		const name = serverName(detail.server);
		return pageMetadata({
			description: `${name}, a Team Fortress 2 server on titan.tf: who is playing, the map now and the server's stats.`,
			// opengraph-image.tsx next to this page draws the server's card.
			image: null,
			path: `/servers/${slug}`,
			title: name,
		});
	}
	const place = regionPlace(slug);
	return { title: place ? `Servers in ${place}` : "Servers by game version" };
}

/** /servers/<region> (legacy region filter) or /servers/<serverId> (detail). */
export default async function Page({
	params,
	searchParams,
}: {
	params: Promise<{ slug: string }>;
	searchParams: Promise<{ connect?: string }>;
}) {
	const { slug } = await params;
	if (REGION_SLUGS.has(slug)) {
		const { connect } = await searchParams;
		return <ServersPage connect={connect} region={slug} />;
	}
	if (!OBJECT_ID.test(slug)) {
		notFound();
	}
	const initial = await loadServer(slug);
	if (!initial) {
		notFound();
	}
	return (
		<PageContainer className="max-w-6xl">
			<BackLink href="/servers">Servers</BackLink>
			<ServerDetail initial={initial} />
			{runsMachineAttacks(initial.server) ? <MaWeaponBansSection /> : null}
		</PageContainer>
	);
}
