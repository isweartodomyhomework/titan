"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { PinIcon } from "lucide-react";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";
import { errorToast } from "./feedback";
import type { FeedPost } from "./types";

/**
 * Staff pin a post to the top of the home feed, or unpin it (#811). Every
 * feed list is read again afterwards (also the ones Back and Forward show),
 * so no tab keeps an old pin.
 */
export function useHomePin(post: FeedPost) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (pinned: boolean) =>
			api.put<{ pinned: boolean }>(`/api/social/staff/posts/${post.id}/pin`, {
				pinned,
			}),
		onError: (error) => errorToast(error),
		onSuccess: async ({ pinned }) => {
			toast.success(pinned ? "Pinned to home" : "Unpinned from home");
			await queryClient.invalidateQueries({ queryKey: ["social", "feed"] });
		},
	});
}

/** Staff may pin a post everyone can read; guild-only posts stay off home. */
export const canPinToHome = (post: FeedPost): boolean =>
	post.canModerate && post.deleted === 0 && !post.guild?.only;

/** The line over a pinned post at the top of the home feed. */
export function HomePinnedLine() {
	return (
		<div
			className="-mb-2 flex min-h-6 items-center gap-1.5 px-4 pt-3 font-semibold text-muted-foreground text-xs"
			data-home-pin=""
		>
			<PinIcon aria-hidden="true" className="size-3.5" />
			Pinned
		</div>
	);
}
