// Cuts the head and shoulders out of a see-through picture of a whole merc.
// The classes differ in height and hats differ more, so the cut is measured
// on the picture itself: from the top of the hat down, centred on the head.

/** What counts as drawn: the soft edge of a shadow does not. */
const SOLID = 96;
/** The side of the cut, as a part of the figure's height. */
const SIDE = 0.46;
/** The top part of the figure that holds the hat and the head. */
const HEAD = 0.2;
/** Room over the hat, as a part of the side. */
const HEADROOM = 0.12;

export interface BustBox {
	side: number;
	x: number;
	y: number;
}

/** Where to cut, in the picture's pixels; null for an empty picture. */
export function bustBox(
	pixels: Uint8ClampedArray,
	width: number,
	height: number
): BustBox | null {
	const solid = (x: number, y: number) =>
		(pixels[(y * width + x) * 4 + 3] ?? 0) > SOLID;
	const drawn = (y: number) => {
		for (let x = 0; x < width; x += 1) {
			if (solid(x, y)) {
				return true;
			}
		}
		return false;
	};
	let top = 0;
	while (top < height && !drawn(top)) {
		top += 1;
	}
	if (top === height) {
		return null;
	}
	let bottom = height - 1;
	while (!drawn(bottom)) {
		bottom -= 1;
	}
	const tall = bottom - top + 1;
	let sum = 0;
	let count = 0;
	for (let y = top; y < top + tall * HEAD; y += 1) {
		for (let x = 0; x < width; x += 1) {
			if (solid(x, y)) {
				sum += x;
				count += 1;
			}
		}
	}
	const side = Math.round(tall * SIDE);
	return {
		side,
		x: Math.round(sum / count - side / 2),
		y: Math.round(top - side * HEADROOM),
	};
}

/** The bust of the merc in the picture, as an address an img can show. */
export async function cutBust(url: string): Promise<string | null> {
	const picture = new Image();
	picture.src = url;
	await picture.decode();
	const { naturalHeight: height, naturalWidth: width } = picture;
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	context?.drawImage(picture, 0, 0);
	const box =
		context &&
		bustBox(context.getImageData(0, 0, width, height).data, width, height);
	if (!box) {
		return null;
	}
	canvas.width = box.side;
	canvas.height = box.side;
	context.drawImage(picture, -box.x, -box.y);
	const blob = await new Promise<Blob | null>((resolve) => {
		canvas.toBlob(resolve, "image/webp", 0.9);
	});
	return blob ? URL.createObjectURL(blob) : null;
}
