/**
 * The section card (#435): the section's title and one line about it on the
 * left, its picture from the site's own art in the panel (lib/og/sections.ts).
 * Pictures and text are compiled into the build, so there is no API read.
 */
import { Backdrop, body, type Drawable, Heading } from "./card-parts";
import { Frame, PanelMark } from "./frame";
import { picture } from "./images";
import { threadTitleStep } from "./layout";
import { type SectionCard, sectionCard } from "./sections";
import { clampText } from "./text";
import { COLORS, OG_SIZE } from "./theme";

const SECTION_PANEL = 560;
const TEXT_WIDTH = 540;

export interface SectionCardModel extends SectionCard {
	key: string;
}

/** The card of the section at `key` ("shop", "arcade/giveaways"), or null when there is none. */
export function loadSection(
	key: string[] | undefined
): Promise<SectionCardModel | null> {
	const joined = (key ?? []).map(decodeURIComponent).join("/");
	const card = sectionCard(joined);
	return Promise.resolve(card ? { ...card, key: joined } : null);
}

export function SectionCardView({
	cover,
	model,
	text,
}: {
	cover: string | null;
	model: SectionCardModel;
	text: Drawable;
}) {
	const title = text(model.title);
	const line = text(clampText(model.line, 150));
	return (
		<Frame
			kind={model.kind}
			panel={<Backdrop src={cover} width={SECTION_PANEL} />}
			panelContent={
				cover ? undefined : (
					<PanelMark height={260} top={185} width={SECTION_PANEL} />
				)
			}
			panelWidth={SECTION_PANEL}
		>
			<div style={body(176, TEXT_WIDTH)}>
				{title ? (
					<Heading
						lineHeight={1.06}
						step={{ ...threadTitleStep(title), lines: 3 }}
						text={title}
						width={TEXT_WIDTH}
					/>
				) : null}
				{line ? (
					<div
						style={{
							color: COLORS.mutedForeground,
							display: "block",
							fontSize: 28,
							fontWeight: 500,
							lineClamp: 4,
							lineHeight: 1.35,
							marginTop: title ? 26 : 0,
							overflow: "hidden",
							width: TEXT_WIDTH - 20,
						}}
					>
						{line}
					</div>
				) : null}
			</div>
		</Frame>
	);
}

/** Section pictures fill a 560 x 630 panel, cut from the middle. */
const COVER = {
	fit: "cover",
	format: "jpeg",
	height: OG_SIZE.height,
	width: SECTION_PANEL,
} as const;

/** Drawer for cardImage (render.tsx). */
export const drawSection = async (model: SectionCardModel, text: Drawable) => (
	<SectionCardView
		cover={await picture(model.picture, COVER)}
		model={model}
		text={text}
	/>
);
