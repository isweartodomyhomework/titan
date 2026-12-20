/**
 * The game server card: region, name, map and live player count left, the
 * server cover at full brightness in the panel.
 */
import {
	Backdrop,
	body,
	type Drawable,
	display,
	Heading,
	muted,
	oneLine,
} from "./card-parts";
import { Frame, PAD, PanelMark } from "./frame";
import { fillShare, serverNameStep } from "./layout";
import type { ServerCardModel } from "./models";
import { COLORS } from "./theme";

const SERVER_PANEL = 640;

export function ServerCard({
	cover,
	model,
	text,
}: {
	cover: string | null;
	model: ServerCardModel;
	text: Drawable;
}) {
	const name = text(model.name);
	const region = text(model.region);
	const map = model.map ? text(model.map) : "";
	const share = fillShare(model.players, model.slots);
	return (
		<Frame
			kind="Server"
			panel={<Backdrop src={cover} width={SERVER_PANEL} />}
			panelContent={
				cover ? undefined : (
					<PanelMark height={300} top={165} width={SERVER_PANEL} />
				)
			}
			panelWidth={SERVER_PANEL}
		>
			<div style={body(170, 520)}>
				{region ? (
					<div style={{ ...muted(28), ...oneLine }}>{region}</div>
				) : null}
				{name ? (
					<div style={{ display: "flex", marginTop: region ? 10 : 0 }}>
						<Heading
							lineHeight={1.02}
							step={serverNameStep(name)}
							text={name}
							width={520}
						/>
					</div>
				) : null}
				{map ? (
					<div
						style={{
							...oneLine,
							fontSize: 32,
							fontWeight: 700,
							marginTop: 16,
						}}
					>
						{map}
					</div>
				) : null}
			</div>
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					gap: 18,
					left: PAD,
					position: "absolute",
					top: 474,
				}}
			>
				<div style={{ alignItems: "center", display: "flex", gap: 16 }}>
					<div
						style={{
							backgroundColor: model.live
								? COLORS.live
								: COLORS.mutedForeground,
							borderRadius: 11,
							display: "flex",
							height: 22,
							width: 22,
						}}
					/>
					{model.live ? (
						<div style={{ alignItems: "baseline", display: "flex", gap: 16 }}>
							<div style={{ ...display(58, 1), display: "flex" }}>
								{`${model.players}/${model.slots}`}
							</div>
							<div style={muted(28)}>players online</div>
						</div>
					) : (
						<div
							style={{
								...display(58, 1),
								color: COLORS.mutedForeground,
								display: "flex",
							}}
						>
							Offline
						</div>
					)}
				</div>
				{model.live ? (
					<div
						style={{
							backgroundColor: COLORS.track,
							borderRadius: 7,
							display: "flex",
							height: 14,
							overflow: "hidden",
							width: 440,
						}}
					>
						<div
							style={{
								backgroundColor: COLORS.live,
								borderRadius: 7,
								display: "flex",
								height: 14,
								width: Math.round(440 * share),
							}}
						/>
					</div>
				) : null}
			</div>
		</Frame>
	);
}
