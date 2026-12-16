import type { GuildPickedContract } from "@hype/contracts/guild-contracts";
import type { GuildWeekResults } from "@hype/contracts/guild-week-scores";
import { COUNTED_MEMBERS } from "@hype/contracts/guilds-rules";
import { cn } from "@hype/ui/lib/utils";
import type { CSSProperties, ReactNode } from "react";

import { Num } from "@/components/core/num";

import { MedalDisc, PlayerFace } from "../parts";
import { MEDAL_NAMES, ordinal } from "../words";

/** A block of the recap that rises in, one after the other. Still when motion is reduced. */
export function Reveal({
	children,
	className,
	step,
}: {
	children: ReactNode;
	className?: string;
	step: number;
}) {
	return (
		<div
			className={cn(
				"motion-safe:fade-in motion-safe:slide-in-from-bottom-3 motion-safe:animate-in motion-safe:duration-500",
				className
			)}
			style={
				{
					animationDelay: `${step * 140}ms`,
					animationFillMode: "both",
				} as CSSProperties
			}
		>
			{children}
		</div>
	);
}

export function Tile({
	children,
	title,
}: {
	children: ReactNode;
	title: string;
}) {
	return (
		<section className="flex h-full flex-col rounded-2xl border bg-card p-4">
			<h2 className="mb-3 font-display font-extrabold text-lg uppercase leading-none">
				{title}
			</h2>
			{children}
		</section>
	);
}

/** One medal per picked contract: the highest the bar reached when the week closed. */
export function ContractMedals({
	contracts,
}: {
	contracts: readonly GuildPickedContract[];
}) {
	return (
		<Tile title="Contracts">
			{contracts.length === 0 ? (
				<p className="text-muted-foreground text-sm">
					No guild contracts were picked that week.
				</p>
			) : (
				<ul className="grid flex-1 grid-cols-3 gap-2">
					{contracts.map((contract) => (
						<li
							className="flex flex-col items-center gap-1.5 text-center"
							key={contract.contractId}
						>
							<MedalDisc
								className="h-[68px] w-12"
								medal={contract.medal ?? "bronze"}
								reached={contract.medal !== null}
								ribbon
							/>
							<span className="font-semibold text-xs leading-tight">
								{contract.name}
							</span>
							<span className="text-[11px] text-muted-foreground">
								{contract.medal ? MEDAL_NAMES[contract.medal] : "No medal"}
							</span>
						</li>
					))}
				</ul>
			)}
		</Tile>
	);
}

/** The member with the most points, and the viewer's own week below. */
export function BestMemberTile({
	scores,
	viewerId,
}: {
	scores: GuildWeekResults;
	viewerId: string | null;
}) {
	const { best, you } = scores;
	return (
		<Tile title="Best member">
			{best ? (
				<div className="flex flex-1 flex-col items-center justify-center gap-2 text-center">
					<span className="relative">
						<PlayerFace className="size-16" player={best.player} />
						<span className="absolute -right-3 -bottom-1 rounded bg-[#f2c14e] px-1 font-display font-extrabold text-[#3d2c05] text-xs uppercase leading-4">
							MVP
						</span>
					</span>
					<p className="font-semibold">
						{best.player.name}
						{best.player.userId === viewerId ? " (you)" : ""}
					</p>
					<p className="font-display font-extrabold text-2xl tabular-nums leading-none">
						<Num value={best.points} />
						<span className="ml-1 font-normal font-sans text-muted-foreground text-xs">
							points
						</span>
					</p>
				</div>
			) : (
				<p className="flex-1 text-muted-foreground text-sm">
					Nobody scored that week.
				</p>
			)}
			{best ? (
				<p className="mt-3 border-t pt-3 text-center text-muted-foreground text-xs">
					{you ? (
						<>
							You: {ordinal(you.place)} with <Num value={you.points} />
							{you.counted
								? ", counted"
								: `, outside the best ${COUNTED_MEMBERS}`}
						</>
					) : (
						"You scored no points that week."
					)}
				</p>
			) : null}
		</Tile>
	);
}
