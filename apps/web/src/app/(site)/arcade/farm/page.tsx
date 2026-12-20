import type { FarmState } from "@hype/contracts/farm";
import type { Metadata } from "next";

import { FarmGame } from "@/components/arcade/farm/farm-game";
import { FarmSignedOut } from "@/components/arcade/farm/farm-signed-out";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetForPage } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = pageMetadata({
	description:
		"Titan Farm: plant a seed, water it with the drips that fill your tank while you are away, and harvest crops for credits and XP. An arcade game with no stakes.",
	path: "/arcade/farm",
	title: "Titan Farm",
});

const PATH = "/arcade/farm";

const CRUMBS = breadcrumbList([
	{ name: "Arcade", path: "/arcade" },
	{ name: "Titan Farm", path: "/arcade/farm" },
]);

export default async function TitanFarmPage() {
	const me = await getMe();
	if (!me) {
		return (
			<>
				<JsonLd data={CRUMBS} />
				<FarmSignedOut callbackURL={PATH} />
			</>
		);
	}
	const farm = await apiGetForPage<FarmState>("/api/farm", undefined, {
		callbackURL: PATH,
	});
	return (
		<>
			<JsonLd data={CRUMBS} />
			<FarmGame initial={farm} />
		</>
	);
}
