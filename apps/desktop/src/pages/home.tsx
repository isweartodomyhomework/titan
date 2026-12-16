import { AccountCard, NewsCard } from "../components/home-account";
import { DownloadsCard, ServersCard } from "../components/home-cards";
import { HomeHero } from "../components/home-hero";
import { PageBody } from "../components/page";

/**
 * The launcher at a glance (issue #570): play, the busiest servers, the
 * packs, the account and what's new, each card leading to its page.
 */
export function HomePage({ onGo }: { onGo: (page: string) => void }) {
	return (
		<PageBody className="space-y-4 pt-6">
			<HomeHero onGo={onGo} />
			<div className="grid @3xl:grid-cols-2 items-start gap-4">
				<ServersCard onGo={onGo} />
				<DownloadsCard onGo={onGo} />
				<AccountCard onGo={onGo} />
				<NewsCard />
			</div>
		</PageBody>
	);
}
