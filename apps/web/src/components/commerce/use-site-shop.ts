"use client";

import type { FlairBuyResult, FlairMine } from "@hype/contracts/flair";
import type {
	WardrobeResponse,
	WardrobeUnlockResult,
} from "@hype/contracts/wardrobe";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { FLAIR_QUERY_KEY } from "@/components/flair/use-my-flair";
import { useFlags } from "@/hooks/use-flags";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { useAttemptKeys, useInvalidateCommerce } from "./hooks";
import type { BuyableSiteItem, SiteShopItem } from "./site-shop";
import { toastError } from "./use-api-error";

/** The Cosmetics part's query (wardrobe-view.tsx): one cache for both. */
const WARDROBE_KEY = ["wardrobe"] as const;

const NONE: ReadonlySet<string> = new Set();

/**
 * The Wardrobe items the signed-in viewer owns, from the Cosmetics part's
 * query (GET /api/wardrobe), and whether the Wardrobe is on (its `wardrobe`
 * flag; its routes answer 404 while it is off).
 */
export function useWardrobeOwned(): {
	enabled: boolean;
	owned: ReadonlySet<string>;
} {
	const { data: me } = useMe();
	const flags = useFlags();
	const wardrobe = useQuery({
		enabled: Boolean(me) && flags.wardrobe,
		queryFn: () => api.get<WardrobeResponse>("/api/wardrobe"),
		queryKey: [...WARDROBE_KEY, me?.user.id ?? null],
		staleTime: 30_000,
	});
	return {
		enabled: flags.wardrobe,
		owned: wardrobe.data?.owned ? new Set(wardrobe.data.owned) : NONE,
	};
}

/**
 * What the signed-in viewer owns of the site look items, read from the same
 * queries the Loadout reads (GET /api/flair/mine, GET /api/wardrobe), so a
 * purchase here shows as owned there; a Titan+ perk is theirs while they
 * have Titan+. `flair` is the Flair answer, for the try-on preview.
 */
export function useSiteShopOwned() {
	const { data: me } = useMe();
	const flair = useQuery({
		enabled: Boolean(me),
		queryFn: () => api.get<FlairMine>("/api/flair/mine"),
		queryKey: FLAIR_QUERY_KEY,
	});
	const wardrobeOwned = useWardrobeOwned().owned;
	const flairOwned = flair.data ? new Set(flair.data.owned) : NONE;
	const owns = (item: SiteShopItem) => {
		if (item.source === "plus") {
			return Boolean(me?.plus);
		}
		return (item.source === "flair" ? flairOwned : wardrobeOwned).has(item.id);
	};
	return { flair: flair.data, owns };
}

const scope = (item: BuyableSiteItem) => `buy:${item.ref}`;

/**
 * Buy a site look item through its own catalogue's route: Flair with
 * POST /api/flair/:id/buy, a Wardrobe cosmetic with POST
 * /api/wardrobe/:id/unlock. Each charges its catalogue's price in credits and
 * stores the unlock the Loadout reads; a retry of the same attempt reuses its
 * Idempotency-Key, so it is never charged twice.
 */
export function useBuySiteItem() {
	const attempts = useAttemptKeys();
	const queryClient = useQueryClient();
	const invalidateCommerce = useInvalidateCommerce();
	const refresh = (item: BuyableSiteItem) =>
		Promise.all([
			invalidateCommerce(),
			queryClient.invalidateQueries({
				queryKey: item.source === "flair" ? FLAIR_QUERY_KEY : WARDROBE_KEY,
			}),
		]);
	return useMutation({
		meta: { refreshed: true },
		mutationFn: (item: BuyableSiteItem) => {
			const init = { idempotencyKey: attempts.keyFor(scope(item)) };
			const id = encodeURIComponent(item.id);
			return item.source === "flair"
				? api.post<FlairBuyResult>(`/api/flair/${id}/buy`, undefined, init)
				: api.post<WardrobeUnlockResult>(
						`/api/wardrobe/${id}/unlock`,
						undefined,
						init
					);
		},
		onError: async (error, item) => {
			attempts.settle(scope(item), error);
			toastError(error);
			await refresh(item);
		},
		onSuccess: async (_result, item) => {
			attempts.done(scope(item));
			toast.success(
				item.source === "flair"
					? `${item.name} is yours. Wear it from your Loadout.`
					: `${item.name} is yours. It is in your Loadout's Cosmetics.`
			);
			await refresh(item);
		},
	});
}
