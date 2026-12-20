import type { UpdatesFacets, UpdatesPage } from "@hype/contracts/updates";
import type { Metadata } from "next";

import { EventHistory } from "@/components/events/event-history";
import { EventsHome } from "@/components/events/events-home";
import { EventsNav, NewEventButton } from "@/components/events/events-nav";
import type { LiveAndSoon } from "@/components/events/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetOrNull, apiGetPublicOrNull } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description:
		"Community events on Titan's Team Fortress 2 servers: what is live right now, what starts next and the history of every past event, grouped by the year it ran.",
	path: "/events",
	title: "Events",
});

export default async function EventsPage() {
	const [initial, history, facets] = await Promise.all([
		apiGetOrNull<LiveAndSoon>("/api/events").catch(() => null),
		apiGetPublicOrNull<UpdatesPage>("/api/updates", { type: "event" }).catch(
			() => null
		),
		apiGetPublicOrNull<UpdatesFacets>("/api/updates/facets").catch(() => null),
	]);
	const years = (facets?.typeYears ?? [])
		.filter((t) => t.type === "event")
		.map(({ count, year }) => ({ count, year }));
	return (
		<PageContainer>
			<JsonLd data={breadcrumbList([{ name: "Events", path: "/events" }])} />
			<EventsNav />
			<PageHeader
				actions={<NewEventButton />}
				description="Live, upcoming and past community events."
				title="Events"
			/>
			<div className="space-y-10">
				<EventsHome initial={initial} />
				{history && history.total > 0 ? (
					<EventHistory initial={history} years={years} />
				) : null}
			</div>
		</PageContainer>
	);
}
