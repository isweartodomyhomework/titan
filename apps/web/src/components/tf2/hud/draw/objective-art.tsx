// The objectives TF2 draws in code on the in-game screen: King of the Hill
// clocks, the tournament round counter, control points and capturing, the
// boss bar and the flags. Each draws inside its panel's box.

import type { ArtProps, ArtTable } from "./context";
import { at, Bar, FACES, FaceWords, Plate } from "./kit";
import { Picture } from "./pictures";

/** How far a round timer has run: what is left is light, what has gone is dark. */
export function TimerRing({ gone }: { gone: number }) {
	const turn = `${Math.round(gone * 360)}deg`;
	return (
		<i
			className="hb-ring"
			style={{
				background: `conic-gradient(var(--hb-ring-off) 0 ${turn}, var(--hb-ring-on) ${turn})`,
			}}
		/>
	);
}

/** One team's King of the Hill clock, laid out as TF2's time panel. */
function TeamClock({ ctx, team }: ArtProps & { team: "blu" | "red" }) {
	return (
		<>
			<Picture name={`clock-${team}`} style={at(16, 9, 78, 33)} />
			<span className="hb-centre" style={at(23, 11, 45, 31)}>
				<FaceWords ctx={ctx} face={FACES.clock}>
					{team === "blu" ? "1:52" : "2:40"}
				</FaceWords>
			</span>
			<span style={at(67, 16, 20, 20)}>
				<TimerRing gone={team === "blu" ? 0.38 : 0.11} />
			</span>
		</>
	);
}

/** Rounds won in a tournament match, as pips. */
function RoundCounter({ ctx }: ArtProps) {
	return (
		<Plate className="hb-centre hb-fill hb-row">
			<FaceWords colour="var(--hb-blu)" ctx={ctx} face={FACES.smallNumber}>
				2
			</FaceWords>
			<FaceWords ctx={ctx} face={FACES.label}>
				Round 4
			</FaceWords>
			<FaceWords colour="var(--hb-red)" ctx={ctx} face={FACES.smallNumber}>
				1
			</FaceWords>
		</Plate>
	);
}

/** Five control points of an attack and defend map, by their owner team. */
const POINTS = [
	{ id: "a", owner: "blu" },
	{ id: "b", owner: "blu" },
	{ id: "c", owner: "neutral" },
	{ id: "d", owner: "red" },
	{ id: "e", owner: "red" },
] as const;
const KOTH_POINT = [{ id: "koth", owner: "neutral" }] as const;

/** A control point's icon and the space to the next, in TF2's units. */
const POINT_SIZE = 33;
const POINT_GAP = 9;

/** The control point icons, centred at the top of their strip. */
function ControlPoints({ ctx, panel }: ArtProps) {
	const shown = ctx.state.objective === "koth" ? KOTH_POINT : POINTS;
	const wide = shown.length * (POINT_SIZE + POINT_GAP) - POINT_GAP;
	return (
		<span
			className="hb-points"
			style={at(panel.frame.wide / 2 - wide / 2, 0, wide, POINT_SIZE)}
		>
			{shown.map((point) => (
				<span className="hb-point" key={point.id}>
					<Picture name={`point-${point.owner}`} />
				</span>
			))}
		</span>
	);
}

/** Standing on a point: its icon filling up, and how many cap it. */
function Capture({ ctx }: ArtProps) {
	return (
		<span className="hb-centre hb-fill hb-row">
			<span className="hb-point">
				<Picture name="point-neutral" />
				<span className="hb-point__taken">
					<Picture name="point-blu" />
				</span>
			</span>
			<FaceWords ctx={ctx} face={FACES.number}>
				x2
			</FaceWords>
		</span>
	);
}

/** A boss's health over the top of the screen. */
function BossHealth({ ctx }: ArtProps) {
	return (
		<span className="hb-centre hb-fill hb-stack">
			<FaceWords ctx={ctx} face={FACES.name}>
				Monoculus
			</FaceWords>
			<Bar colour="#8ee07a" fill={0.55} />
		</span>
	);
}

/** Where each compass points, in degrees. */
const BEARINGS = { blu: -62, red: 48 } as const;

/** A flag at home: the compass that points to it, with the briefcase on it, as flagstatus.res lays it out. */
function Flag({ panel }: ArtProps) {
	const team = panel.def.id === "blueFlag" ? "blu" : "red";
	const turn = { transform: `rotate(${BEARINGS[team]}deg)` };
	return (
		<>
			<Picture
				name={`compass-${team}`}
				style={{ ...at(40, 0, 80, 80), ...turn }}
			/>
			<Picture name="briefcase" style={at(65, 28, 30, 30)} />
			<Picture name="flag-home" style={at(75, 26, 30, 30)} />
		</>
	);
}

/** The compass alone, while you carry the enemy's flag home. */
function Carried() {
	const style = { transform: `rotate(${BEARINGS.red}deg)` };
	return <Picture name="compass-blu" style={style} />;
}

export const OBJECTIVE_ART: ArtTable = {
	"game:bossHealth": BossHealth,
	"game:capture": Capture,
	"game:controlPoints": ControlPoints,
	"game:flags.blueFlag": Flag,
	"game:flags.carried": Carried,
	"game:flags.redFlag": Flag,
	"game:kothTimer.blue": (props) => <TeamClock {...props} team="blu" />,
	"game:kothTimer.red": (props) => <TeamClock {...props} team="red" />,
	"game:roundCounter": RoundCounter,
};
