import type { SantaState } from "@hype/contracts/secret-santa";
import type { Metadata } from "next";

import { SantaPage } from "@/components/secret-santa/santa-page";
import { apiGet } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"A gift exchange between Titan players: put in a gift from your inventory, get matched with another player, open yours on 25 December.",
	path: "/secret-santa",
	title: "Secret Santa",
});

/**
 * /secret-santa: one page that changes with the stage of the event. The
 * state is public (a signed-out visitor sees the event and a sign-in button)
 * and is fetched here so the first HTML already shows the right stage.
 */
export default async function SecretSantaPage() {
	let initial: SantaState | null = null;
	try {
		initial = await apiGet<SantaState>("/api/secret-santa/state");
	} catch {
		// The client view loads it again and shows the error with a retry.
	}
	return <SantaPage initial={initial} />;
}
