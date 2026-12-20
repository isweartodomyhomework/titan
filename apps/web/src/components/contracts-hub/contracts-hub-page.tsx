"use client";

import type {
	ContractsHub,
	HubClaimResult,
	HubDropResult,
	HubResult,
	HubTakeResult,
} from "@hype/contracts/contracts-hub";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { creditsToastIcon } from "@/components/core/credits-toast";
import { useInvalidateMe } from "@/hooks/use-me";
import { api, errorMessage } from "@/lib/api-client";
import { formatCredits } from "@/lib/format";
import { CONTRACTS_HUB_KEY } from "@/lib/live/query-keys";
import { livePoll } from "@/lib/query-policy";
import { toast } from "@/lib/toast";

import { ContractsHubView } from "./contracts-hub-view";
import { hasViewParams, viewHref, viewToQuery } from "./hub-url";
import { rewardsLine } from "./hub-words";
import type { HubActions, HubView } from "./types";

const HUB = "/api/progression/hub";
const QUERY_KEY = CONTRACTS_HUB_KEY;
/** How long the view rests before it is saved for the player. */
const SAVE_DELAY_MS = 800;

/** Where a card's pin goes: a quest's held quest, else the contract run. */
function pinPath(hub: ContractsHub, id: string): string {
	const kind = hub.contracts.find((c) => c.id === id)?.kind;
	return kind === "quest"
		? `${HUB}/quests/${id}/pin`
		: `${HUB}/contracts/${id}/pin`;
}

/**
 * The contracts hub on live data: the first answer comes with the page, then
 * the hub refetches every minute and on focus (progress arrives from the game
 * servers). Every action answers with the hub after the change, so the page
 * shows what the server decided, never a guess. The filters and sort run on
 * the API, stay in the URL and are saved per player (a bare `/contracts`
 * opens the last view).
 */
export function ContractsHubPage({
	banner,
	initial,
	initialView,
}: {
	/** A strip under the header (the legend hunt while it is on). */
	banner?: ReactNode;
	initial: ContractsHub;
	/** The view the page opened with (from the URL, else the saved one). */
	initialView: HubView;
}) {
	const router = useRouter();
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const [view, setView] = useState(initialView);
	const viewRef = useRef(initialView);
	const savedRef = useRef(viewToQuery(initialView));
	const [pending, setPending] = useState<string[]>([]);
	const { data: hub, refetch } = useQuery({
		initialData: initial,
		queryFn: () => {
			const qs = viewToQuery(viewRef.current);
			return api.get<ContractsHub>(qs ? `${HUB}?${qs}` : HUB);
		},
		queryKey: QUERY_KEY,
		refetchInterval: livePoll(60_000),
		refetchOnWindowFocus: true,
	});
	const signedIn = Boolean(hub.viewer);

	// A bare /contracts opened the saved view: show it in the address bar.
	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		if (!hasViewParams(params) && viewToQuery(initialView) !== "") {
			router.replace(viewHref(initialView) as Route, { scroll: false });
		}
	}, [initialView, router]);

	// Remember the view for the player once it rests. A shared link opened
	// as is does not overwrite it; only a change made here does.
	useEffect(() => {
		const qs = viewToQuery(view);
		if (!signedIn || qs === savedRef.current) {
			return;
		}
		const timer = window.setTimeout(() => {
			savedRef.current = qs;
			api.put(`${HUB}/view`, view).catch(() => {
				// Saving is a nicety; the URL still holds the view.
				savedRef.current = "";
			});
		}, SAVE_DELAY_MS);
		return () => window.clearTimeout(timer);
	}, [view, signedIn]);

	function changeView(next: HubView) {
		viewRef.current = next;
		setView(next);
		router.replace(viewHref(next) as Route, { scroll: false });
		refetch().catch(() => undefined);
	}

	/** Run one request per id; each answer replaces the hub. */
	async function act<T extends { hub: ContractsHub }>(
		ids: string[],
		request: (id: string) => Promise<T>,
		done: (results: T[]) => void
	) {
		setPending((list) => [...list, ...ids]);
		const results: T[] = [];
		try {
			for (const id of ids) {
				// biome-ignore lint/performance/noAwaitInLoops: one claim at a time, each answer is the new hub
				const result = await request(id);
				queryClient.setQueryData(QUERY_KEY, result.hub);
				results.push(result);
			}
		} catch (error) {
			toast.error(errorMessage(error));
			await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
		} finally {
			setPending((list) => list.filter((id) => !ids.includes(id)));
			if (results.length > 0) {
				done(results);
			}
		}
	}

	/**
	 * Take a contract off the board. The answer is the hub with the run on the
	 * clock. A refusal refetches the hub (the card may be gone or locked now)
	 * and is said on the card; when the card left the board, in a toast.
	 */
	async function take(id: string): Promise<string | null> {
		setPending((list) => [...list, id]);
		try {
			const result = await api.post<HubTakeResult>(
				`${HUB}/contracts/${id}/take`
			);
			queryClient.setQueryData(QUERY_KEY, result.hub);
			toast.success(`${result.name} taken`, {
				description: "It is on the clock. Its tasks count while you play.",
			});
			return null;
		} catch (error) {
			const message = errorMessage(error);
			await queryClient.invalidateQueries({ queryKey: QUERY_KEY });
			const after = queryClient.getQueryData<ContractsHub>(QUERY_KEY);
			if (!after?.contracts.some((c) => c.id === id)) {
				toast.error(message);
			}
			return message;
		} finally {
			setPending((list) => list.filter((one) => one !== id));
		}
	}

	const actions: HubActions = {
		onClaim: (ids) =>
			act(
				ids,
				(id) => api.post<HubClaimResult>(`${HUB}/contracts/${id}/claim`),
				(results) => {
					invalidateMe();
					const rewards = results.flatMap((r) => r.rewards);
					toast.success(
						results.length === 1
							? `${results[0]?.name} claimed`
							: "Rewards claimed",
						{
							description:
								rewards.length > 0
									? `You received ${rewardsLine(rewards)}.`
									: undefined,
						}
					);
				}
			),
		onDrop: (id) =>
			act(
				[id],
				(one) => api.post<HubDropResult>(`${HUB}/contracts/${one}/drop`),
				([result]) => {
					invalidateMe();
					toast.success(`${result?.name} dropped`, {
						description:
							(result?.chargedCents ?? 0) > 0
								? `${formatCredits(result?.chargedCents ?? 0, { unit: true })} was taken from your credits.`
								: "Dropping it cost nothing.",
						icon:
							(result?.chargedCents ?? 0) > 0 ? creditsToastIcon : undefined,
					});
				}
			),
		onPin: (id, pinned) =>
			act(
				[id],
				// Quests pin their held quest; jobs, side and class contracts their
				// run (#979). Each lives in its own store on the server.
				(one) => api.put<HubResult>(pinPath(hub, one), { pinned }),
				() => undefined
			),
		onReport: (id, body) =>
			act(
				[id],
				(one) => api.post<HubResult>(`${HUB}/quests/${one}/report`, body),
				() =>
					toast.success("Report sent", {
						description: "Staff see it in the reported contracts list.",
					})
			),
		onTake: take,
		pending,
	};

	return (
		<ContractsHubView
			actions={actions}
			banner={banner}
			hub={hub}
			onViewChange={changeView}
			view={view}
		/>
	);
}
