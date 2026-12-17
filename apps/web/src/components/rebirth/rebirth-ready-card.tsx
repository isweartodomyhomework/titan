"use client";

import { rebirthRule } from "@hype/contracts/rebirth";
import { buttonVariants } from "@hype/ui/components/button";
import type { Route } from "next";
import Link from "next/link";
import { RebirthMark } from "@/components/rebirth/rebirth-mark";
import { useMe } from "@/hooks/use-me";

/** Home's note for a player whose level is high enough for a rebirth. */
export function RebirthReadyCard() {
	const me = useMe().data;
	if (!me?.profile) {
		return null;
	}
	const next = (me.rebirths ?? 0) + 1;
	const rule = rebirthRule(next);
	if (me.level < rule.level) {
		return null;
	}
	return (
		<section className="rounded-2xl bg-muted/60 p-4">
			<div className="mb-2 flex items-center justify-between gap-3">
				<h2 className="font-display font-extrabold text-[22px] uppercase leading-none">
					Rebirth
				</h2>
				<RebirthMark count={next} size="md" />
			</div>
			<p className="text-sm">
				You can start your level over for {rule.boost}x career XP, for good.
			</p>
			<Link
				className={buttonVariants({
					className: "mt-3 w-full",
					size: "sm",
				})}
				href={"/rebirth" as Route}
			>
				See your rebirth
			</Link>
		</section>
	);
}
