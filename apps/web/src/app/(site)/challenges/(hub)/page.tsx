import { buttonVariants } from "@hype/ui/components/button";
import { BookOpenIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ChallengesHub } from "@/components/challenges/challenges-hub";
import { CommunityCard } from "@/components/challenges/community-card";
import type { CommunityOverview, Hub } from "@/components/challenges/types";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { type PageSearchParams, searchQueryOf } from "@/lib/search-query";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	description:
		"Live challenge sets count on their own while you play. Check your progress here.",
	title: "Challenges",
};

export default async function ChallengesPage({
	searchParams,
}: {
	searchParams: Promise<PageSearchParams>;
}) {
	const params = await searchParams;
	const code = typeof params.code === "string" ? params.code : undefined;
	const me = await getMe();
	const [hub, community] = await Promise.all([
		me
			? apiGetForPage<Hub>("/api/challenges/hub", undefined, {
					callbackURL: "/challenges",
				})
			: null,
		// The community card is optional: hide it when it can't load.
		apiGetOrNull<CommunityOverview>("/api/challenges/community").catch(
			() => null
		),
	]);

	return (
		<PageContainer className="space-y-6">
			<PageHeader
				actions={
					<Link
						className={buttonVariants({ size: "sm", variant: "outline" })}
						href="/challenges/law-modules"
					>
						<BookOpenIcon /> LAW modules
					</Link>
				}
				description="Live challenge sets count on their own while you play. Check your progress here."
				title="Challenges"
			/>
			{community ? <CommunityCard data={community} /> : null}
			{hub ? (
				<ChallengesHub
					initial={hub}
					initialCode={code}
					query={searchQueryOf(params)}
				/>
			) : (
				<SignInRequired
					callbackURL={
						code
							? `/challenges?code=${encodeURIComponent(code)}`
							: "/challenges"
					}
					description="Follow your challenge progress across our servers and redeem event codes."
					title="Sign in to track challenges"
				/>
			)}
		</PageContainer>
	);
}
