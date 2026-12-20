import type { LfgTagsResponse } from "@hype/contracts/chat";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LfgForm } from "@/components/chat/lfg-form";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage } from "@/lib/api";
import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata: Metadata = { ...NOINDEX, title: "New party" };

export default async function NewPartyPage() {
	const me = await getMe();
	if (!me) {
		redirect("/login?callbackURL=/servers/parties/new");
	}
	const options = await apiGetForPage<LfgTagsResponse>("/api/chat/lfg/tags");
	return (
		<PageContainer className="max-w-3xl">
			<BackLink href="/servers/parties">Parties</BackLink>
			<PageHeader
				description="Find players to team up with on the servers."
				title="New party"
			/>
			<LfgForm options={options} />
		</PageContainer>
	);
}
