import type { Metadata } from "next";

import { SafeGame } from "@/components/casino/safe-game";
import type { SafeView } from "@/components/casino/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { apiGetOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Guess the 4-digit PIN of the safe with lucky coins earned on Titan's TF2 servers. Codes already tried are locked out, and whoever opens it takes the whole pot.",
	path: "/arcade/breakthesafe",
	title: "Break the Safe",
});

export default async function BreakTheSafePage() {
	const initial = await apiGetOrNull<SafeView>("/api/casino/safe");
	return (
		<>
			<JsonLd
				data={breadcrumbList([
					{ name: "Arcade", path: "/arcade" },
					{ name: "Break the Safe", path: "/arcade/breakthesafe" },
				])}
			/>
			<SafeGame initial={initial} />
		</>
	);
}
