// The Chat Megaphone (titan#935), built in code on the shared item stage
// (item-art-stage.js).
//
//   megaphone  a red megaphone with a white band and rim, a dark bell inside,
//              a black mouthpiece and a pistol grip with a trigger
//   bubble     a cream chat bubble reading "HEY!" in the display font,
//              coming out of the bell
//
// 2D touches: sound lines out of the bell and a sparkle.
import {
	BoxGeometry,
	CylinderGeometry,
	DoubleSide,
	ExtrudeGeometry,
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	PlaneGeometry,
	Shape,
	TorusGeometry,
	Vector2,
	Vector3,
} from "three";
import { canvas2d, colorTexture, sparkle } from "./item-art-stage.js";

/** The horn along +Y: narrow end, wide end and their radii. */
const HORN = { back: -0.55, front: 0.45, r0: 0.1, r1: 0.4 };
const MOUTH = new Vector3(0, HORN.front, 0);
/** The horn's pose in the item, and where its mouth and axis end up. */
const TILT = -Math.PI / 2 + 0.38;
const AT = new Vector3(-0.3, -0.25, 0);
const AXIS = new Vector3(0, 1, 0).applyAxisAngle(new Vector3(0, 0, 1), TILT);
const MOUTH_AT = AXIS.clone().multiplyScalar(HORN.front).add(AT);

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.6,
		clearcoatRoughness: 0.25,
		color,
		roughness: 0.4,
		...extra,
	});

const dark = paint(0x24_22_26, { roughness: 0.55 });
const white = paint(0xf4_ee_e0);

/** Horn paint: red with one white band (canvas top is the wide end). */
function hornTexture() {
	const [canvas, c] = canvas2d(256, 512);
	c.fillStyle = "#c8352e";
	c.fillRect(0, 0, 256, 512);
	c.fillStyle = "#f4eee0";
	c.fillRect(0, 512 * 0.3, 256, 512 * 0.1);
	c.fillStyle = "rgba(255, 255, 255, 0.12)";
	c.fillRect(0, 512 * 0.62, 256, 512 * 0.03);
	return colorTexture(canvas);
}

/** The chat bubble: a cream rounded box with a tail and "HEY!". */
function bubbleTexture(font) {
	const w = 512;
	const h = 320;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#c8352e";
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `170px ${font || "sans-serif"}`;
	c.fillText("HEY!", w / 2, h / 2 + 10, w * 0.84);
	return colorTexture(canvas);
}

function buildHorn() {
	const horn = new Group();
	const profile = [
		[HORN.r0 * 0.7, HORN.back],
		[HORN.r0, HORN.back],
		[HORN.r0 * 1.4, -0.2],
		[HORN.r1 * 0.62, 0.15],
		[HORN.r1, HORN.front],
	].map(([x, y]) => new Vector2(x, y));
	const shell = new LatheGeometry(profile, 72);
	const pos = shell.getAttribute("position");
	const uv = shell.getAttribute("uv");
	for (let i = 0; i < uv.count; i += 1) {
		uv.setY(i, (pos.getY(i) - HORN.back) / (HORN.front - HORN.back));
	}
	horn.add(new Mesh(shell, paint(0xff_ff_ff, { map: hornTexture() })));
	// The dark inside of the bell.
	const inner = new LatheGeometry(
		profile.map((p) => new Vector2(p.x * 0.94, p.y + 0.004)),
		72
	);
	horn.add(new Mesh(inner, paint(0x2a_26_2a, { side: DoubleSide })));
	// White rim round the mouth.
	const rim = new Mesh(new TorusGeometry(HORN.r1, 0.035, 16, 72), white);
	rim.rotation.x = Math.PI / 2;
	rim.position.copy(MOUTH);
	horn.add(rim);
	// Mouthpiece at the narrow end.
	const piece = new Mesh(new CylinderGeometry(0.085, 0.11, 0.14, 32), dark);
	piece.position.y = HORN.back - 0.06;
	horn.add(piece);
	// The pistol grip under the narrow end, with a trigger.
	const grip = new Mesh(new BoxGeometry(0.13, 0.12, 0.3), dark);
	grip.position.set(0.13, HORN.back + 0.16, 0);
	grip.rotation.z = 0;
	const handle = new Mesh(new CylinderGeometry(0.055, 0.06, 0.3, 24), dark);
	handle.position.set(0.24, HORN.back + 0.12, 0);
	handle.rotation.z = Math.PI / 2 - 0.25;
	const trigger = new Mesh(new BoxGeometry(0.05, 0.08, 0.04), white);
	trigger.position.set(0.2, HORN.back + 0.24, 0);
	horn.add(grip, handle, trigger);
	return horn;
}

function buildBubble(font) {
	const bubble = new Group();
	const shape = new Shape();
	const w = 0.86;
	const h = 0.5;
	const r = 0.14;
	shape.moveTo(-w / 2 + r, -h / 2);
	shape.lineTo(-0.12, -h / 2);
	shape.lineTo(-0.3, -h / 2 - 0.18);
	shape.lineTo(-0.26, -h / 2);
	shape.lineTo(w / 2 - r, -h / 2);
	shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
	shape.lineTo(w / 2, h / 2 - r);
	shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
	shape.lineTo(-w / 2 + r, h / 2);
	shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
	shape.lineTo(-w / 2, -h / 2 + r);
	shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
	const body = new Mesh(
		new ExtrudeGeometry(shape, {
			bevelSegments: 4,
			bevelSize: 0.02,
			bevelThickness: 0.02,
			depth: 0.05,
		}),
		paint(0xf4_e4_bf, { roughness: 0.5 })
	);
	bubble.add(body);
	const text = new Mesh(
		new PlaneGeometry(w * 0.92, (w * 0.92 * 320) / 512),
		paint(0xff_ff_ff, {
			alphaTest: 0.4,
			clearcoat: 0,
			map: bubbleTexture(font),
			transparent: true,
		})
	);
	text.position.z = 0.075;
	bubble.add(text);
	return bubble;
}

export const chatMegaphone = {
	build(font) {
		const item = new Group();
		const horn = buildHorn();
		horn.rotation.z = TILT;
		horn.position.copy(AT);
		const bubble = buildBubble(font);
		bubble.position.set(0.55, 0.62, 0.1);
		bubble.rotation.set(0, -0.2, 0.08);
		item.add(horn, bubble);
		return item;
	},
	fit: 0.84,
	glow: [255, 140, 110],
	overlay(ctx, at, size) {
		const s = size / 512;
		// Sound lines out of the bell, beside the bubble.
		const [mx, my] = at(MOUTH_AT);
		const [ax, ay] = at(MOUTH_AT.clone().addScaledVector(AXIS, 0.3));
		const dir = Math.atan2(ay - my, ax - mx);
		ctx.save();
		ctx.globalCompositeOperation = "lighter";
		ctx.lineCap = "round";
		ctx.strokeStyle = "rgba(255, 232, 190, 0.75)";
		ctx.lineWidth = 11 * s;
		for (const a of [0.6, 0.95, 1.3]) {
			const r0 = 118 * s;
			const r1 = (a === 0.95 ? 178 : 160) * s;
			ctx.beginPath();
			ctx.moveTo(mx + Math.cos(dir + a) * r0, my + Math.sin(dir + a) * r0);
			ctx.lineTo(mx + Math.cos(dir + a) * r1, my + Math.sin(dir + a) * r1);
			ctx.stroke();
		}
		ctx.restore();
		const [x, y] = at(new Vector3(-0.42, -0.08, 0.3));
		sparkle(ctx, x, y, 20 * s);
	},
	pose: { x: 0.18, y: -0.35, z: 0 },
};
