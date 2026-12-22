// 30 Waves challenges (titantf/titan#435): every 30-wave mission's bonus goals
// and the shared milestones, from the game contract's catalogue. Static: it
// changes only with a build.
import type { Metadata } from "next";

import { MvmChallengePackPage } from "@/components/mvm-challenges/pack-page";
import { mvmChallengeMetadata } from "@/components/mvm-challenges/packs";

export const metadata: Metadata = mvmChallengeMetadata("30-waves");

export default function ThirtyWavesChallengesPage() {
	return <MvmChallengePackPage slug="30-waves" />;
}
