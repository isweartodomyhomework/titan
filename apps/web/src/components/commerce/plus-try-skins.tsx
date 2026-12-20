// The Titan+ player skins (titan-cosmetics/skin_data.sp, g_sSkinPlus): the
// model your class turns into with !skins, moving with your class's own
// animations. The pictures are TF2 Wiki renders of the same game models
// (public/art/tf2/CREDITS.md); the Skeleton takes your team's colour.
import Image from "next/image";

import type { Team } from "@/components/tf2-scene/screen/lines";

export const PLUS_SKINS = [
	{ file: "horsemann", name: "Horseless Headless Horsemann" },
	{ file: "merasmus", name: "Merasmus" },
	{ file: "skeleton", name: "Skeleton" },
	{ file: "skeleton-king", name: "Skeleton King" },
	// Yeti is off the skin menu until it animates (#834); skins/yeti.webp stays for then.
] as const;

export type PlusSkin = (typeof PLUS_SKINS)[number]["name"];

export const SKIN_OPTIONS = PLUS_SKINS.map(({ name }) => ({
	label: name,
	value: name,
}));

function pictureOf(skin: PlusSkin, team: Team): string {
	const file =
		PLUS_SKINS.find((entry) => entry.name === skin)?.file ?? "horsemann";
	const teamed = file === "skeleton" ? `skeleton-${team}` : file;
	return `/art/tf2/skins/${teamed}.webp`;
}

/** The skin standing on the 2Fort bridge, the map of the chat and HUD scene. */
export function SkinStage({ skin, team }: { skin: PlusSkin; team: Team }) {
	return (
		<figure aria-label={`The ${skin} skin`} className="tf2-skin-stage">
			<Image
				alt={`${skin} player skin`}
				className="tf2-skin-stage-model"
				height={480}
				key={skin}
				src={pictureOf(skin, team)}
				unoptimized
				width={400}
			/>
		</figure>
	);
}
