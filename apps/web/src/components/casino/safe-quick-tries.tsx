"use client";

import { Button } from "@hype/ui/components/button";
import { DicesIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { countLabel } from "./format";
import { randomSafeCode } from "./quick-stake";
import { QuickAmounts } from "./quick-stake-bar";
import type { TryCodeResult } from "./types";

const TRY_CHIPS = [1, 5, 10, 25];

/**
 * Tries several random codes in a row: 1, 5, 10 or 25, or 10%, 50% or All
 * of the tries the player can pay for. Codes anyone already tried are
 * skipped, and the run stops when the safe opens or explodes, on an error,
 * or when the player presses Stop.
 */
export function QuickTries({
	cost,
	luckycoins,
	onTry,
	ready,
	taken,
}: {
	cost: number;
	luckycoins: number;
	/** Tries one code; rejects when the try failed (the error is shown). */
	onTry: (code: number) => Promise<TryCodeResult>;
	/** Signed in with enough lucky coins for one try. */
	ready: boolean;
	/** Codes tried by anyone, kept fresh while a run is going. */
	taken: ReadonlySet<number>;
}) {
	const [count, setCount] = useState(0);
	const [done, setDone] = useState(0);
	const [target, setTarget] = useState(0);
	const [running, setRunning] = useState(false);
	const latest = useRef(taken);
	const stop = useRef(false);
	useEffect(() => {
		latest.current = taken;
	}, [taken]);
	useEffect(
		() => () => {
			stop.current = true;
		},
		[]
	);
	const max = cost > 0 ? Math.floor(luckycoins / cost) : 0;
	const tries = Math.min(count, max);

	const run = async () => {
		stop.current = false;
		setDone(0);
		setTarget(tries);
		setRunning(true);
		const used = new Set<number>();
		try {
			for (let i = 0; i < tries && !stop.current; i++) {
				const code = randomSafeCode(new Set([...latest.current, ...used]));
				if (code === null) {
					break;
				}
				used.add(code);
				// biome-ignore lint/performance/noAwaitInLoops: one try at a time, each may end the safe
				const result = await onTry(code);
				setDone(i + 1);
				if (result.result === "unlocked" || result.exploded) {
					break;
				}
			}
		} catch {
			// The failed try already showed its error.
		} finally {
			setRunning(false);
		}
	};

	return (
		<div className="space-y-2">
			<p className="flex items-center gap-1 text-muted-foreground text-xs">
				<DicesIcon className="size-3.5" />
				Random tries
			</p>
			<QuickAmounts
				chips={TRY_CHIPS}
				label="Number of random tries"
				max={running ? 0 : max}
				onChange={setCount}
				value={tries}
			/>
			<div className="flex flex-wrap items-center gap-2">
				{running ? (
					<Button
						onClick={() => {
							stop.current = true;
						}}
						type="button"
						variant="outline"
					>
						<SquareIcon />
						Stop
					</Button>
				) : (
					<Button
						disabled={!ready || tries === 0}
						onClick={run}
						type="button"
					>
						{tries > 0
							? `Try ${countLabel(tries, "random code", "random codes")} for ${countLabel(tries * cost, "lucky coin", "lucky coins")}`
							: "Try random codes"}
					</Button>
				)}
				{running || done > 0 ? (
					<span
						aria-live="polite"
						className="text-muted-foreground text-sm tabular-nums"
					>
						{running ? `${done} of ${target} tried` : `${done} tried`}
					</span>
				) : null}
			</div>
		</div>
	);
}
