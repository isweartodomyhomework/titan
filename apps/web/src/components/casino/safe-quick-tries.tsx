"use client";

import { SAFE_BATCH_MAX, type SafeBatchResult } from "@hype/contracts/casino";
import { BottomSheet, SheetBody } from "@hype/ui/components/bottom-sheet";
import { Button } from "@hype/ui/components/button";
import { Spinner } from "@hype/ui/components/spinner";
import { useIsMobile } from "@hype/ui/hooks/use-mobile";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DicesIcon } from "lucide-react";
import { useState } from "react";
import { useInvalidateMe } from "@/hooks/use-me";
import { ApiError, api } from "@/lib/api-client";
import { SAFE_KEY } from "@/lib/live/query-keys";
import { toast } from "@/lib/toast";
import { countLabel } from "./format";
import { QuickAmounts } from "./quick-stake-bar";
import { SafeBatchSummary } from "./safe-batch-result";

const TRY_CHIPS = [1, 5, 10, 25];

/**
 * Tries several random untried codes at once: 1, 5, 10 or 25, or 10%, 50% or
 * All of the tries the player can pay for (at most SAFE_BATCH_MAX). One
 * server call runs the whole batch (#1199) and answers with the code that
 * opened the safe or that none worked; phones show that in a bottom sheet.
 */
export function QuickTries({
	cost,
	luckycoins,
	onTried,
	ready,
	safeId,
	untried,
}: {
	cost: number;
	luckycoins: number;
	/** The batch answered: turn the 3D dial and mark the codes. */
	onTried: (result: SafeBatchResult) => Promise<void>;
	/** Signed in with enough lucky coins for one try, no single try going. */
	ready: boolean;
	safeId: string;
	/** Codes nobody tried yet on this safe. */
	untried: number;
}) {
	const queryClient = useQueryClient();
	const invalidateMe = useInvalidateMe();
	const phone = useIsMobile();
	const [count, setCount] = useState(0);
	const [result, setResult] = useState<SafeBatchResult | null>(null);
	const [sheet, setSheet] = useState(false);
	const batch = useMutation({
		mutationFn: (n: number) =>
			api.post<SafeBatchResult>("/api/casino/safe/try-batch", {
				count: n,
				safeId,
			}),
		onError: (error) => {
			toast.error(
				error instanceof ApiError && error.status === 401
					? "Sign in to try codes."
					: error.message
			);
		},
		onMutate: () => setResult(null),
		onSettled: () => {
			queryClient.invalidateQueries({ queryKey: SAFE_KEY });
			invalidateMe();
		},
		onSuccess: async (res) => {
			setResult(res);
			setSheet(phone);
			await onTried(res);
		},
	});
	const affordable = cost > 0 ? Math.floor(luckycoins / cost) : 0;
	const max = Math.min(affordable, SAFE_BATCH_MAX, untried);
	const tries = Math.min(count, max);
	const busy = batch.isPending;

	return (
		<div className="space-y-2">
			<p className="flex items-center gap-1 text-muted-foreground text-xs">
				<DicesIcon className="size-3.5" />
				Random tries · up to {SAFE_BATCH_MAX} codes at once
			</p>
			<QuickAmounts
				chips={TRY_CHIPS}
				label="Number of random tries"
				max={busy ? 0 : max}
				onChange={setCount}
				value={tries}
			/>
			<div className="flex flex-wrap items-center gap-2">
				<Button
					disabled={!ready || busy || tries === 0}
					onClick={() => batch.mutate(tries)}
					type="button"
				>
					{busy ? <Spinner /> : null}
					{busy
						? `Trying ${countLabel(batch.variables ?? tries, "code", "codes")}…`
						: null}
					{!busy && tries > 0
						? `Try ${countLabel(tries, "random code", "random codes")} for ${countLabel(tries * cost, "lucky coin", "lucky coins")}`
						: null}
					{busy || tries > 0 ? null : "Try random codes"}
				</Button>
				{phone && result && !sheet ? (
					<Button onClick={() => setSheet(true)} type="button" variant="ghost">
						Last result
					</Button>
				) : null}
			</div>
			{result && !phone ? <SafeBatchSummary result={result} /> : null}
			{phone ? (
				<BottomSheet
					onOpenChange={setSheet}
					open={sheet && result !== null}
					title="Random tries"
				>
					<SheetBody className="px-4 pt-1 pb-4">
						{result ? <SafeBatchSummary result={result} /> : null}
					</SheetBody>
				</BottomSheet>
			) : null}
		</div>
	);
}
