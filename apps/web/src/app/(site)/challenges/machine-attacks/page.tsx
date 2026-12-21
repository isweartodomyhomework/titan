// Machine Attacks challenges (titantf/titan#435): every mission's bonus goals,
// from the game contract's catalogue. Static: it changes only with a build.
import type { Metadata } from "next";

import { MvmChallengePackPage } from "@/components/mvm-challenges/pack-page";
import { mvmChallengeMetadata } from "@/components/mvm-challenges/packs";

export const metadata: Metadata = mvmChallengeMetadata("machine-attacks");

export default function MachineAttacksChallengesPage() {
	return <MvmChallengePackPage slug="machine-attacks" />;
}
