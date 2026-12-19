import type { LegendsHunt as Hunt } from "@hype/contracts/legends-hunt";

import { LegendsFight } from "./legends-fight";
import { LegendsHuntTime } from "./legends-hunt-time";

/**
 * Chapter I while Defeat the 7 Legends is on: what the hunt is in two
 * lines, then the boss fight (legends-fight.tsx). The seven legends, each a
 * real titan player with one health pool shared by every game server, follow
 * in the chapter's roster (legends-seven.tsx), each shown once.
 */
export function LegendsHunt({ hunt }: { hunt: Hunt }) {
	return (
		<div className="rotl-hunt" data-home={hunt.allBeaten ? "" : undefined}>
			<p className="rotl-hunt-lede">
				A boss fight for the whole community. Kills, captures, healing,
				contracts and hits on its giant robot, on every Titan server, all come
				off one shared health bar. The hunt ends{" "}
				<LegendsHuntTime value={hunt.endsAt} />.
			</p>

			<LegendsFight legends={hunt.legends} />
		</div>
	);
}
