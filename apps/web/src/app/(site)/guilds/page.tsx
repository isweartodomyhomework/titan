import type { GuildSummary, MyGuilds } from "@hype/contracts/guilds";
import { GUILD_BASE_SEATS } from "@hype/contracts/guilds-rules";
import type { PageResult } from "@hype/contracts/pagination";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { SearchIcon } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { MyGuildPanel } from "@/components/guilds/my-guild-panel";
import { BoardView } from "@/components/guilds-hq/board/board-view";
import { GuildsNav } from "@/components/guilds-hq/guilds-nav";
import { boardFromList } from "@/components/guilds-hq/live/board-from-list";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { apiGetForPage, apiGetOrNull } from "@/lib/api";
import { getMe } from "@/lib/session";

export const metadata: Metadata = {
	description: "Player guilds ranked by the total XP of their members.",
	title: "Guilds",
};

const PAGE_SIZE = 25;

interface Props {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const one = (v: string | string[] | undefined) =>
	(Array.isArray(v) ? v[0] : v) ?? "";

const guildHref = (tag: string) => `/guilds/${encodeURIComponent(tag)}`;

function pageHref(page: number, q: string): Route {
	const params = new URLSearchParams();
	if (q) {
		params.set("q", q);
	}
	if (page > 1) {
		params.set("page", String(page));
	}
	const qs = params.toString();
	return (qs ? `/guilds?${qs}` : "/guilds") as Route;
}

/** Search by tag or name: a plain form, so the result has its own address. */
function GuildSearch({ q }: { q: string }) {
	return (
		<search className="w-full sm:w-auto">
			<form action="/guilds" className="flex gap-2">
				<Input
					aria-label="Search by tag or name"
					className="min-w-0 flex-1 sm:w-56 sm:flex-none"
					defaultValue={q}
					maxLength={32}
					name="q"
					placeholder="Tag or name"
				/>
				<Button type="submit" variant="secondary">
					<SearchIcon /> Search
				</Button>
			</form>
		</search>
	);
}

function Pager({ page, pages, q }: { page: number; pages: number; q: string }) {
	if (pages <= 1) {
		return null;
	}
	return (
		<nav
			aria-label="Leaderboard pages"
			className="flex items-center justify-between text-sm"
		>
			{page > 1 ? (
				<Link className="hover:underline" href={pageHref(page - 1, q)}>
					Previous
				</Link>
			) : (
				<span />
			)}
			<span className="text-muted-foreground">
				Page {page} of {pages}
			</span>
			{page < pages ? (
				<Link className="hover:underline" href={pageHref(page + 1, q)}>
					Next
				</Link>
			) : (
				<span />
			)}
		</nav>
	);
}

/** /guilds: the guild leaderboard, with your guild and invites above it. */
export default async function GuildsPage({ searchParams }: Props) {
	const query = await searchParams;
	const q = one(query.q).trim().slice(0, 32);
	const page = Math.min(
		10_000,
		Math.max(1, Number.parseInt(one(query.page), 10) || 1)
	);
	const me = await getMe();
	const [list, mine] = await Promise.all([
		apiGetForPage<PageResult<GuildSummary>>("/api/guilds", {
			limit: PAGE_SIZE,
			page,
			q: q || undefined,
		}),
		me ? apiGetOrNull<MyGuilds>("/api/guilds/me") : null,
	]);
	const own = mine?.membership?.guild ?? null;
	const ownHref = own ? guildHref(own.tag) : null;
	return (
		<PageContainer className="space-y-6">
			<GuildsNav
				current="board"
				links={{
					board: "/guilds",
					hq: ownHref,
					join: own ? null : "/guilds/discover",
					manage: ownHref ? `${ownHref}/manage` : "/guilds",
					results: ownHref ? `${ownHref}/results` : null,
				}}
			/>
			<PageHeader
				actions={<GuildSearch q={q} />}
				className="pb-0"
				description={`Teams of up to ${GUILD_BASE_SEATS} players, ranked by the total XP of their members.`}
				title="Guilds"
			/>
			<MyGuildPanel mine={mine} />
			<section aria-labelledby="guild-board" className="space-y-6">
				<h2
					className={q ? "font-semibold text-lg" : "sr-only"}
					id="guild-board"
				>
					{q ? `Guilds matching "${q}"` : "Leaderboard"}
				</h2>
				{list.items.length > 0 ? (
					<BoardView
						board={boardFromList(list.items, own)}
						hrefFor={guildHref}
						pinMine={!q}
						podium={page === 1 && !q}
						scoreLabel="Total XP"
					/>
				) : (
					<p className="rounded-xl bg-tint p-6 text-center text-muted-foreground text-sm">
						{q
							? "No guild matches that tag or name."
							: "No guilds yet. Be the first to start one."}
					</p>
				)}
				<Pager page={list.page} pages={list.pages} q={q} />
			</section>
		</PageContainer>
	);
}
