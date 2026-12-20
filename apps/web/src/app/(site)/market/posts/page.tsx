import { buttonVariants } from "@hype/ui/components/button";
import { PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import {
	boardParams,
	filtersFromSearch,
} from "@/components/market/posts/board-query";
import { MyPosts } from "@/components/market/posts/my-posts";
import { PostsBoard } from "@/components/market/posts/posts-board";
import type { TradePostPage } from "@/components/market/posts/types";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import { BackLink } from "@/components/site/back-link";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SignInRequired } from "@/components/site/sign-in-required";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";
import { SubNav } from "@/components/site/sub-nav";
import { apiGetForPage } from "@/lib/api";
import { NOINDEX, pageMetadata } from "@/lib/seo";
import { getMe } from "@/lib/session";
import type { Me } from "@/lib/types";

type Search = Record<string, string | string[] | undefined>;

interface Props {
	searchParams: Promise<Search>;
}

const isMine = (search: Search) => search.scope === "mine";

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	// Your own posts are a private view of the board: out of search.
	return isMine(await searchParams)
		? { ...NOINDEX, title: "My trade posts" }
		: pageMetadata({
				description:
					"Trade posts on the Titan market: players say which items they have and what they want for them, and you answer with a trade offer. Newest bumps come first.",
				path: "/market/posts",
				title: "Trade posts",
			});
}

/** The board and your own posts, one tab each (/market/posts/mine redirects here). */
function PostsTabs() {
	return (
		<SubNav
			items={[
				{ exact: true, href: "/market/posts", title: "Board" },
				{ href: "/market/posts?scope=mine", title: "Your posts" },
			]}
			label="Trade posts"
		/>
	);
}

const newPost = (
	<Link className={buttonVariants({ size: "sm" })} href="/market/posts/new">
		<PlusIcon aria-hidden="true" data-icon="inline-start" />
		New trade post
	</Link>
);

/** `?scope=mine`: the signed-in player's own trade posts, in every state. */
async function MyTradePosts({ me }: { me: Me | null }) {
	const initial = me
		? await apiGetForPage<TradePostPage>("/api/market/posts/mine", undefined, {
				callbackURL: "/market/posts?scope=mine",
			})
		: null;
	return (
		<PageContainer>
			<BackLink className="mb-3" href="/market">
				Market
			</BackLink>
			<PostsTabs />
			<PageHeader
				actions={me ? newPost : null}
				description="Bump a post to put it back on top of the board: once every 60 minutes per post, free. Posts close after 14 days without a bump."
				title="My trade posts"
			/>
			{initial ? (
				<MyPosts initial={initial} />
			) : (
				<SignInRequired
					callbackURL="/market/posts?scope=mine"
					description="Your trade posts are tied to your Steam account."
					title="Sign in to see your trade posts"
				/>
			)}
		</PageContainer>
	);
}

/** The trade posts board: every open post, recently bumped first. */
export default async function TradePostsPage({ searchParams }: Props) {
	const [search, me] = await Promise.all([searchParams, getMe()]);
	if (isMine(search)) {
		return <MyTradePosts me={me} />;
	}
	const filters = filtersFromSearch(search, Boolean(me));
	const initial = await apiGetForPage<TradePostPage>(
		"/api/market/posts",
		boardParams(filters),
		{ callbackURL: "/market/posts" }
	);
	return (
		<PageContainer>
			<JsonLd
				data={breadcrumbList([
					{ name: "Market", path: "/market" },
					{ name: "Trade posts", path: "/market/posts" },
				])}
			/>
			<BackLink className="mb-3" href="/market">
				Market
			</BackLink>
			<PostsTabs />
			<PageHeader
				actions={
					me ? newPost : <SteamSignInButton callbackURL="/market/posts" />
				}
				description="Post what you have and what you want for it. Others send you a trade offer and you pick. A trade post is open to offers; a Market listing sells at once for a fixed price."
				title="Trade posts"
			/>
			<PostsBoard initial={initial} initialFilters={filters} />
		</PageContainer>
	);
}
