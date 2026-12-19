"use client";

import { useQuery } from "@tanstack/react-query";
import { NewspaperIcon, ScrollTextIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import type { HomePanel } from "@/components/social/types";
import { api } from "@/lib/api-client";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";
import { validDate } from "@/lib/utc";

import {
	WidgetCard,
	WidgetEmpty,
	WidgetLoading,
	WidgetThumb,
} from "../widget-card";
import { useWidgetSeed } from "../widget-seed";

/** The home panel's read (apps/server routes/social/feed.ts, cached 60 s). */
const PANEL_PATH = "/api/social/home";

const DAY = new Intl.DateTimeFormat("en-US", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
});

interface NewsLine {
	/** The post's banner, or "" (the kind's icon shows instead). */
	banner: string;
	date: string;
	href: Route;
	kind: "News" | "Patch notes";
	title: string;
}

/** The newest blog post or patch note of the panel, or null. */
export function latestNews(panel: HomePanel | null): NewsLine | null {
	if (!panel) {
		return null;
	}
	const lines: NewsLine[] = [
		...panel.news.blogs.map((blog) => ({
			banner: blog.banner?.trim() ?? "",
			date: blog.publishedAt,
			href: `/blog/${blog.id}` as Route,
			kind: "News" as const,
			title: blog.title,
		})),
		...panel.news.patches.map((patch) => ({
			banner: patch.banner?.trim() ?? "",
			date: patch.publishedAt,
			href: `/patches/${encodeURIComponent(patch.number)}` as Route,
			kind: "Patch notes" as const,
			title: `Patch ${patch.number}${patch.title ? ` (${patch.title})` : ""}`,
		})),
	];
	lines.sort((a, b) => b.date.localeCompare(a.date));
	return lines[0] ?? null;
}

/**
 * Latest news: the newest patch note or blog announcement, one line with a
 * link (same tab). Starts from the panel the page read on the server
 * (GET /api/social/home) and reads it again when it goes stale.
 */
export function NewsWidget() {
	const seed = useWidgetSeed();
	const { data, isError } = useQuery({
		initialData: seed.panel ?? undefined,
		queryFn: () => api.get<HomePanel>(PANEL_PATH),
		queryKey: ["social", "home", "panel"],
		staleTime: 60_000,
	});
	const line = latestNews(data ?? null);
	const date = line ? validDate(line.date) : null;
	if (!line) {
		return (
			<WidgetCard title={HOME_WIDGET_TITLES.news}>
				{data || isError ? (
					<WidgetEmpty icon={NewspaperIcon}>No news yet.</WidgetEmpty>
				) : (
					<WidgetLoading rows={1} />
				)}
			</WidgetCard>
		);
	}
	return (
		<WidgetCard title={HOME_WIDGET_TITLES.news}>
			<Link
				className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 outline-none hover:bg-background/70 focus-visible:ring-2 focus-visible:ring-ring"
				href={line.href}
			>
				<WidgetThumb
					icon={line.kind === "News" ? NewspaperIcon : ScrollTextIcon}
					shape="wide"
					src={line.banner || null}
				/>
				<span className="min-w-0 flex-1">
					<span className="block truncate font-semibold text-sm group-hover:underline">
						{line.title}
					</span>
					<span className="mt-0.5 block text-muted-foreground text-xs">
						{line.kind}
						{date ? ` · ${DAY.format(date)}` : ""}
					</span>
				</span>
			</Link>
		</WidgetCard>
	);
}
