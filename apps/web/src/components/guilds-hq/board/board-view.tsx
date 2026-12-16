import type { GuildsBoard } from "../types";
import { BannerPodium } from "./banner-podium";
import { BoardRows } from "./board-rows";

/** Guilds on the podium. */
export const PODIUM = 3;

/**
 * The board of all guilds: the top three as a podium of banners, then the
 * rest as rows. `podium` false draws rows only (a later page, a search), and
 * `pinMine` false leaves the viewer's guild out when it is not on the page.
 */
export function BoardView({
	board,
	hrefFor,
	pinMine = true,
	podium = true,
	scoreLabel,
	weekly = false,
}: {
	board: GuildsBoard;
	hrefFor: (tag: string) => string;
	pinMine?: boolean;
	podium?: boolean;
	scoreLabel: string;
	/** The rows carry last week's place, counted members and level. */
	weekly?: boolean;
}) {
	const { mine, rows } = board;
	const onPodium =
		podium &&
		rows.slice(0, PODIUM).some((row) => row.guild.id === mine?.guild.id);
	return (
		<div className="space-y-6">
			{podium ? (
				<BannerPodium hrefFor={hrefFor} rows={rows} scoreLabel={scoreLabel} />
			) : null}
			<BoardRows
				hrefFor={hrefFor}
				mine={mine}
				pinMine={pinMine && !onPodium}
				rows={podium ? rows.slice(PODIUM) : rows}
				scoreLabel={scoreLabel}
				showOpen={!mine}
				weekly={weekly}
			/>
		</div>
	);
}
