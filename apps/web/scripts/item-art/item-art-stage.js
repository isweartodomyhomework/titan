// The shared stage for the code-built item pictures (titan#1048-#1051): the
// same camera, lights, tone mapping, soft glow and 4x supersampling as the
// Encore Ticket (encore-ticket-scene.js), so every item picture sits in the
// same family. Each item is a small scene file that hands renderItem() a
// model, a pose, a glow colour and optional 2D touches drawn over the render
// (sparkles, smoke). Items that are real game models (titan#1130) fetch them
// in load() first; items made of finished 2D renders use composeItem().
// render-item-art.ts draws them in headless Chromium.
import {
	ACESFilmicToneMapping,
	Box3,
	CanvasTexture,
	DirectionalLight,
	Group,
	NoColorSpace,
	PerspectiveCamera,
	PMREMGenerator,
	Scene,
	SRGBColorSpace,
	Vector3,
	WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/** A stable 0..1 noise, so every render looks the same. */
export function noise(seed) {
	const M = 4_294_967_296;
	let s = ((seed % M) + M) % M;
	return () => {
		s = (s * 1_664_525 + 1_013_904_223) % M;
		return s / M;
	};
}

/** A 2D canvas and its context. */
export function canvas2d(w, h) {
	const c = document.createElement("canvas");
	c.width = w;
	c.height = h;
	return [c, c.getContext("2d", { willReadFrequently: true })];
}

/** A colour texture from a canvas. */
export function colorTexture(canvas) {
	const t = new CanvasTexture(canvas);
	t.colorSpace = SRGBColorSpace;
	t.anisotropy = 8;
	return t;
}

/**
 * A normal map from a grey height canvas (white is high). `strength` scales
 * the slopes; `wrapX` treats the left and right edges as joined (for maps
 * that wrap around a lathe).
 */
export function normalFromHeight(heightCanvas, strength, wrapX = false) {
	const w = heightCanvas.width;
	const h = heightCanvas.height;
	const height = heightCanvas
		.getContext("2d", { willReadFrequently: true })
		.getImageData(0, 0, w, h).data;
	const at = (x, y) => {
		const xx = wrapX ? (x + w) % w : Math.min(w - 1, Math.max(0, x));
		const yy = Math.min(h - 1, Math.max(0, y));
		return height[(yy * w + xx) * 4] / 255;
	};
	const [normal, n] = canvas2d(w, h);
	const no = n.createImageData(w, h);
	for (let y = 0; y < h; y += 1) {
		for (let x = 0; x < w; x += 1) {
			const o = (y * w + x) * 4;
			const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
			const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
			const len = Math.hypot(dx, dy, 1);
			no.data[o] = ((-dx / len) * 0.5 + 0.5) * 255;
			no.data[o + 1] = ((dy / len) * 0.5 + 0.5) * 255;
			no.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
			no.data[o + 3] = 255;
		}
	}
	n.putImageData(no, 0, 0);
	const t = new CanvasTexture(normal);
	t.colorSpace = NoColorSpace;
	t.anisotropy = 8;
	return t;
}

/** A four-point sparkle of radius r at (x, y), drawn additively. */
export function sparkle(ctx, x, y, r, color = "255, 244, 200") {
	ctx.save();
	ctx.globalCompositeOperation = "lighter";
	const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 0.7);
	glow.addColorStop(0, `rgba(${color}, 0.9)`);
	glow.addColorStop(1, `rgba(${color}, 0)`);
	ctx.fillStyle = glow;
	ctx.fillRect(x - r, y - r, r * 2, r * 2);
	ctx.fillStyle = `rgba(${color}, 1)`;
	ctx.beginPath();
	const w = r * 0.13;
	ctx.moveTo(x, y - r);
	ctx.quadraticCurveTo(x + w, y - w, x + r, y);
	ctx.quadraticCurveTo(x + w, y + w, x, y + r);
	ctx.quadraticCurveTo(x - w, y + w, x - r, y);
	ctx.quadraticCurveTo(x - w, y - w, x, y - r);
	ctx.fill();
	ctx.restore();
}

/** Halves a canvas down to `px` square with high quality smoothing. */
function shrink(src, px) {
	let out = src;
	let size = src.width;
	while (size > px) {
		const next = Math.max(px, size / 2);
		const [dst, c] = canvas2d(next, next);
		c.imageSmoothingQuality = "high";
		c.drawImage(out, 0, 0, next, next);
		out = dst;
		size = next;
	}
	return out;
}

/**
 * Draws one item into a `px` square canvas (supersampled 4x), lit and
 * framed like the Encore Ticket. `item`:
 *   build(font)       the model, any Object3D
 *   pose              { x, y, z } rotation in radians (XYZ)
 *   fit               share of the frame the model's longest side fills
 *   glow              [r, g, b] of the soft glow behind it
 *   overlay(ctx, at, size)  optional 2D touches over the render; at(v)
 *                     maps a model-space Vector3 to canvas pixels
 *   underlay(ctx, at, size) the same, drawn behind the model
 */
export function renderItem(px, font, item) {
	const big = px * 4;
	const canvas = document.createElement("canvas");
	const renderer = new WebGLRenderer({
		alpha: true,
		antialias: true,
		canvas,
		premultipliedAlpha: true,
		preserveDrawingBuffer: true,
	});
	renderer.setPixelRatio(1);
	renderer.setSize(big, big, false);
	renderer.setClearColor(0x00_00_00, 0);
	renderer.outputColorSpace = SRGBColorSpace;
	renderer.toneMapping = ACESFilmicToneMapping;
	renderer.toneMappingExposure = 0.95;
	const scene = new Scene();
	const pmrem = new PMREMGenerator(renderer);
	scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
	pmrem.dispose();
	scene.environmentIntensity = 0.6;
	const camera = new PerspectiveCamera(24, 1, 0.1, 20);
	camera.position.set(0, 0, 6.2);
	const key = new DirectionalLight(0xff_e6_c4, 2.6);
	key.position.set(-2.5, 3.2, 4);
	const fill = new DirectionalLight(0xc8_d8_ff, 0.5);
	fill.position.set(3, -1.5, 2);
	const rim = new DirectionalLight(0xff_e6_c0, 1.4);
	rim.position.set(2.5, 2.5, -3);
	scene.add(key, fill, rim);

	// Pose the model, then scale and centre it so its longest side on
	// screen fills `fit` of the frame (the ticket fills about 0.78).
	const model = item.build(font);
	model.rotation.set(item.pose.x, item.pose.y, item.pose.z, "XYZ");
	const holder = new Group();
	holder.add(model);
	scene.add(holder);
	holder.updateMatrixWorld(true);
	const box = new Box3().setFromObject(holder, true);
	const span = Math.max(box.max.x - box.min.x, box.max.y - box.min.y);
	const view = 2 * 6.2 * Math.tan((12 * Math.PI) / 180);
	const scale = (view * (item.fit ?? 0.78)) / span;
	const centre = box.getCenter(new Vector3());
	holder.scale.setScalar(scale);
	holder.position.set(-centre.x * scale, -centre.y * scale, -centre.z * scale);
	holder.updateMatrixWorld(true);
	renderer.render(scene, camera);
	const at = (v) => {
		const p = v.clone().applyMatrix4(model.matrixWorld).project(camera);
		return [(p.x * 0.5 + 0.5) * big, (0.5 - p.y * 0.5) * big];
	};

	const [out, ctx] = canvas2d(big, big);
	halo(ctx, big, item.glow);
	item.underlay?.(ctx, at, big);
	ctx.drawImage(canvas, 0, 0);
	item.overlay?.(ctx, at, big);
	renderer.dispose();
	renderer.forceContextLoss();
	return shrink(out, px);
}

/** The soft glow behind every item picture, `glow` as [r, g, b]. */
function halo(ctx, size, glow) {
	const [r, g, b] = glow ?? [255, 170, 90];
	const fill = ctx.createRadialGradient(
		size / 2,
		size / 2,
		0,
		size / 2,
		size / 2,
		size * 0.5
	);
	fill.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.34)`);
	fill.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.12)`);
	fill.addColorStop(0.85, `rgba(${r}, ${g}, ${b}, 0)`);
	ctx.fillStyle = fill;
	ctx.fillRect(0, 0, size, size);
}

/**
 * Draws an item made of finished 2D renders (no 3D model to light) into a
 * `px` square canvas on the same glow and 4x supersampling as renderItem.
 * `item`:
 *   glow             [r, g, b] of the soft glow behind it
 *   draw(ctx, size)  draws the renders onto the size x size canvas
 */
export function composeItem(px, item) {
	const big = px * 4;
	const [out, ctx] = canvas2d(big, big);
	halo(ctx, big, item.glow);
	ctx.imageSmoothingQuality = "high";
	item.draw(ctx, big);
	return shrink(out, px);
}
