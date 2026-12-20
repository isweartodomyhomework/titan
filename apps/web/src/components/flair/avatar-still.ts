// The "My loadout" avatar (#434): the player's head and shoulders as they
// last wore a class in game, drawn once in the browser by the same stage as
// the "Worn in game" card, cut to a square and laid on their team's wall. The
// result is a plain picture, uploaded once and served like any other avatar,
// so no list ever draws 3D. There is no render worker on the server yet; the
// browser that chooses the picture is the one that draws it.

import { AVATAR_PICTURE_SIZE } from "@hype/contracts/avatar-choice";
import type { MercSpec } from "@hype/tf-stage";

import { portraitOf } from "@/components/tf2/loadouts/portraits";
import { cutBust } from "@/components/worn-look/bust-cut";

type Team = "red" | "blu";

/** The team walls of `.worn-avatar` (backdrops-look.css), as sRGB. */
const WALLS: Record<Team, readonly [string, string, string]> = {
	blu: ["#5f9abc", "#2b5b78", "#0e2433"],
	red: ["#c86556", "#7e3029", "#37120e"],
};

/** The bust is under half of the figure, so it is drawn at twice the size. */
const STILL_SCALE = 2;

function loadImage(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error("The still did not load."));
		image.src = url;
	});
}

/**
 * The finished picture: the team wall (as in `.worn-avatar`, lit from 38%
 * down) and the cut bust over it, a WebP square. Null where 3D cannot be
 * drawn or the figure came out empty.
 */
export async function drawLoadoutAvatar(
	spec: MercSpec,
	team: Team
): Promise<Blob | null> {
	const full = await portraitOf(spec, "studio", STILL_SCALE);
	const bust = full ? await cutBust(full) : null;
	if (!bust) {
		return null;
	}
	try {
		const image = await loadImage(bust);
		const side = AVATAR_PICTURE_SIZE;
		const canvas = document.createElement("canvas");
		canvas.width = side;
		canvas.height = side;
		const context = canvas.getContext("2d");
		if (!context) {
			return null;
		}
		const [spot, mid, edge] = WALLS[team];
		const cx = side / 2;
		const cy = side * 0.38;
		// `circle at 50% 38%` reaches the farthest corner.
		const reach = Math.hypot(cx, side - cy);
		const wall = context.createRadialGradient(cx, cy, 0, cx, cy, reach);
		wall.addColorStop(0, spot);
		wall.addColorStop(0.46, mid);
		wall.addColorStop(1, edge);
		context.fillStyle = wall;
		context.fillRect(0, 0, side, side);
		context.imageSmoothingQuality = "high";
		context.drawImage(image, 0, 0, side, side);
		return await new Promise<Blob | null>((resolve) => {
			canvas.toBlob(resolve, "image/webp", 0.92);
		});
	} finally {
		URL.revokeObjectURL(bust);
	}
}
