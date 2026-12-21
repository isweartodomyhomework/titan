import type { Metadata } from "next";

import { MissionMaker } from "@/components/mvm/mission-maker";

export const metadata: Metadata = {
	description:
		"Build Mann vs. Machine missions wave by wave: robots, tanks and support missions, with live checks, rafmod keys kept, and a .pop file to download.",
	title: "Mission Maker",
};

// A tab of Studio (the layout above draws its header and tabs). Works signed
// out: drafts are kept in the browser until missions save to the account.
export default function MissionMakerPage() {
	return <MissionMaker />;
}
