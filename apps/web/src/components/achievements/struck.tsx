"use client";

import { ToastCard } from "@hype/ui/components/toast-card";
import { type ReactNode, useEffect } from "react";
import { ConfettiBurst } from "@/components/core/micro/confetti-burst";
import { toast } from "@/lib/toast";
import {
	type Achievement,
	type AchievementState,
	COIN_METALS,
	taskText,
} from "./catalog";
import { AchievementCoin } from "./coin";
import type { Service } from "./service";
import { ServicePatch } from "./service-patch";

/** The shared titan toast with the new art as its badge and a burst. */
function Frame({
	art,
	title,
	line,
}: {
	art: ReactNode;
	title: string;
	line: string;
}) {
	return (
		<ToastCard
			art
			badge={
				<>
					<ConfettiBurst count={18} spread={70} />
					{art}
				</>
			}
			description={line}
			title={title}
			tone="success"
		/>
	);
}

/** The toast for a coin struck in a new metal. */
export function CoinStruckCard({
	achievement,
	tier,
}: {
	achievement: Achievement;
	tier: number;
}) {
	return (
		<Frame
			art={
				<AchievementCoin achievement={achievement} pop size="sm" tier={tier} />
			}
			line={`${taskText(achievement, achievement.goals[tier] ?? 0)}. Done.`}
			title={`${achievement.name}, struck in ${COIN_METALS[tier]?.name}`}
		/>
	);
}

/** The toast for a new year of service. */
export function ServiceYearCard({ years }: { years: number }) {
	return (
		<Frame
			art={<ServicePatch pop service={{ kind: "years", years }} size="sm" />}
			line="A new patch for your profile. Thanks for sticking around."
			title={`${years} ${years === 1 ? "year" : "years"} of service`}
		/>
	);
}

/** Shows the toast for a coin struck in a new metal. */
export function showCoinStruck(achievement: Achievement, tier: number) {
	toast.custom(() => <CoinStruckCard achievement={achievement} tier={tier} />, {
		duration: 5000,
	});
}

/** Shows the toast for a new year of service. */
export function showServiceYear(years: number) {
	toast.custom(() => <ServiceYearCard years={years} />, { duration: 6000 });
}

interface Seen {
	coins: Record<string, number>;
	years: number;
}

/** At most this many coin toasts at once; the rest are only remembered. */
const MAX_TOASTS = 3;

/**
 * On your own profile: shows a toast for each coin struck in a better metal,
 * and for a new year of service, since this browser last looked. The first
 * look only remembers what is there.
 */
export function useStruckToasts(
	steamId: string,
	states: AchievementState[],
	service: Service,
	own: boolean
) {
	useEffect(() => {
		if (!own) {
			return;
		}
		const key = `titan-struck:${steamId}`;
		let seen: Seen | null = null;
		try {
			seen = JSON.parse(localStorage.getItem(key) ?? "null");
		} catch {
			seen = null;
		}
		const years = service.kind === "years" ? service.years : 0;
		if (seen) {
			const fresh = states
				.filter((s) => s.tier > (seen?.coins[s.achievement.id] ?? -1))
				.sort((a, b) => b.tier - a.tier)
				.slice(0, MAX_TOASTS);
			for (const s of fresh) {
				showCoinStruck(s.achievement, s.tier);
			}
			if (years > (seen.years ?? 0)) {
				showServiceYear(years);
			}
		}
		try {
			localStorage.setItem(
				key,
				JSON.stringify({
					coins: Object.fromEntries(
						states.map((s) => [s.achievement.id, s.tier])
					),
					years,
				} satisfies Seen)
			);
		} catch {
			// Private mode: no toast memory, nothing else changes.
		}
	}, [steamId, states, service, own]);
}
