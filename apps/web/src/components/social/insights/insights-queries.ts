"use client";

// Post insights (#790): the author's queries for one post.
import type {
	InsightAudience,
	InsightRange,
	PostActivity,
	PostActivitySort,
	PostInsights,
} from "@hype/contracts/social-insights";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export const insightsKeys = {
	activity: (postId: string, sort: PostActivitySort) =>
		["social", "insights", postId, "activity", sort] as const,
	all: (postId: string) => ["social", "insights", postId] as const,
	numbers: (postId: string, audience: InsightAudience, range: InsightRange) =>
		["social", "insights", postId, audience, range] as const,
};

export const AUDIENCE_LABEL: Record<InsightAudience, string> = {
	all: "All",
	followers: "Followers",
	others: "Non-followers",
};

export const RANGE_LABEL: Record<InsightRange, string> = {
	day: "First 24 hours",
	since: "Since posted",
	week: "First 7 days",
};

export function usePostInsights(
	postId: string,
	audience: InsightAudience = "all",
	range: InsightRange = "since"
) {
	return useQuery({
		placeholderData: (previous) => previous,
		queryFn: () =>
			api.get<PostInsights>(`/api/social/posts/${postId}/insights`, {
				audience,
				range,
			}),
		queryKey: insightsKeys.numbers(postId, audience, range),
		staleTime: 60_000,
	});
}

export function usePostActivity(
	postId: string,
	sort: PostActivitySort,
	enabled: boolean
) {
	return useInfiniteQuery({
		enabled,
		getNextPageParam: (last: PostActivity) => last.nextCursor ?? undefined,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<PostActivity>(`/api/social/posts/${postId}/activity`, {
				cursor: pageParam,
				sort,
			}),
		queryKey: insightsKeys.activity(postId, sort),
		staleTime: 30_000,
	});
}
