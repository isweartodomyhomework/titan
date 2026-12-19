// The MvM Cash Pack (titan#1074), built in code on the shared item stage
// (item-art-stage.js): a fat bundle of Mann vs. Machine green cash.
//
//   stack    a brick of bright green bills, the top bill printed with a
//            gear and a big $, the paper edges showing on the sides
//   strap    a cream paper band round the middle with a gold $ seal
//   loose    two bills curling off the top of the bundle
//
// 2D touches: two sparkles on the cash.
import {
	BoxGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	PlaneGeometry,
	Vector3,
} from "three";
import { canvas2d, colorTexture, noise, sparkle } from "./item-art-stage.js";

/** The bill and the brick of bills (centred), in model units. */
const BILL = { d: 0.72, w: 1.5 };
const STACK = { h: 0.36 };
const TOP = STACK.h / 2;
/** The paper strap: width along the bill and its thickness. */
const STRAP = { t: 0.012, w: 0.4 };

const GREEN = "#3fa83a";
const DEEP = "#1f6a22";
const PALE = "#a8e08a";

const paper = (extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.15,
		clearcoatRoughness: 0.5,
		color: 0xff_ff_ff,
		roughness: 0.75,
		...extra,
	});

/** A gear of `teeth` teeth round (x, y), outer radius r. */
function gear(c, x, y, r, teeth) {
	c.beginPath();
	for (let i = 0; i < teeth * 2; i += 1) {
		const a0 = (i / (teeth * 2)) * Math.PI * 2;
		const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
		const rr = i % 2 ? r * 0.8 : r;
		c.arc(x, y, rr, a0, a1);
	}
	c.closePath();
}

/** The printed face of one bill. */
function billTexture(font) {
	const w = 1024;
	const h = Math.round((w * BILL.d) / BILL.w);
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = GREEN;
	c.fillRect(0, 0, w, h);
	// Fine engraving lines across the note.
	c.strokeStyle = "rgba(20, 80, 24, 0.22)";
	c.lineWidth = 2;
	for (let x = -h; x < w; x += 14) {
		c.beginPath();
		c.moveTo(x, 0);
		c.lineTo(x + h, h);
		c.stroke();
	}
	// Deep border and a pale inner frame.
	c.strokeStyle = DEEP;
	c.lineWidth = 36;
	c.strokeRect(18, 18, w - 36, h - 36);
	c.strokeStyle = PALE;
	c.lineWidth = 8;
	c.strokeRect(52, 52, w - 104, h - 104);
	// The middle: a pale oval with a deep gear and a big $ on it.
	const cx = w / 2;
	const cy = h / 2;
	c.fillStyle = PALE;
	c.beginPath();
	c.ellipse(cx, cy, h * 0.4, h * 0.36, 0, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = DEEP;
	gear(c, cx, cy, h * 0.31, 12);
	c.fill();
	c.fillStyle = PALE;
	c.beginPath();
	c.arc(cx, cy, h * 0.2, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = DEEP;
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `${Math.round(h * 0.34)}px ${font || "sans-serif"}`;
	c.fillText("$", cx, cy + h * 0.02);
	// A $ in each corner box.
	c.font = `${Math.round(h * 0.17)}px ${font || "sans-serif"}`;
	for (const [x, y] of [
		[128, 118],
		[w - 128, 118],
		[128, h - 112],
		[w - 128, h - 112],
	]) {
		c.fillStyle = DEEP;
		c.beginPath();
		c.arc(x, y, h * 0.11, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = PALE;
		c.fillText("$", x, y + 4);
	}
	// Two side panels of guilloche rings.
	c.strokeStyle = "rgba(220, 255, 200, 0.45)";
	c.lineWidth = 3;
	for (const x of [w * 0.27, w * 0.73]) {
		for (let r = 18; r < h * 0.24; r += 14) {
			c.beginPath();
			c.ellipse(x, cy, r * 1.25, r, 0, 0, Math.PI * 2);
			c.stroke();
		}
	}
	return colorTexture(canvas);
}

/** The side of the brick: many thin paper edges in greens. */
function edgeTexture() {
	const w = 256;
	const h = 256;
	const [canvas, c] = canvas2d(w, h);
	const rand = noise(1074);
	for (let y = 0; y < h; y += 4) {
		const light = 150 + Math.floor(rand() * 60);
		c.fillStyle = `rgb(${light - 70}, ${light + 40}, ${light - 80})`;
		c.fillRect(0, y, w, 3);
		c.fillStyle = "rgb(30, 90, 34)";
		c.fillRect(0, y + 3, w, 1);
	}
	return colorTexture(canvas);
}

/** The strap: cream paper with a deep stripe each side. */
function strapTexture() {
	const w = 256;
	const h = 512;
	const [canvas, c] = canvas2d(w, h);
	c.fillStyle = "#f3e6bf";
	c.fillRect(0, 0, w, h);
	c.fillStyle = "#b8862e";
	c.fillRect(0, 0, 22, h);
	c.fillRect(w - 22, 0, 22, h);
	c.fillStyle = "#d9b25a";
	c.fillRect(30, 0, 6, h);
	c.fillRect(w - 36, 0, 6, h);
	return colorTexture(canvas);
}

/** The round seal on the strap, with a $. */
function sealTexture(font) {
	const s = 512;
	const [canvas, c] = canvas2d(s, s);
	c.fillStyle = "#e2b04a";
	c.fillRect(0, 0, s, s);
	c.strokeStyle = "#8a5a12";
	c.lineWidth = 22;
	c.beginPath();
	c.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2);
	c.stroke();
	c.fillStyle = "#6a400a";
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `${Math.round(s * 0.52)}px ${font || "sans-serif"}`;
	c.fillText("$", s / 2, s / 2 + 12);
	return colorTexture(canvas);
}

function buildStack(font) {
	const stack = new Group();
	const face = paper({ map: billTexture(font) });
	const edge = paper({ map: edgeTexture(), roughness: 0.9 });
	// Box faces: +x, -x, +y (top), -y, +z, -z.
	stack.add(
		new Mesh(new BoxGeometry(BILL.w, STACK.h, BILL.d), [
			edge,
			edge,
			face,
			face,
			edge,
			edge,
		])
	);
	// The strap round the middle, a touch bigger than the brick.
	const strap = paper({ map: strapTexture(), roughness: 0.6 });
	const plain = paper({ color: 0xf3_e6_bf, roughness: 0.6 });
	stack.add(
		new Mesh(
			new BoxGeometry(STRAP.w, STACK.h + STRAP.t * 2, BILL.d + STRAP.t * 2),
			[plain, plain, strap, strap, strap, strap]
		)
	);
	// The gold seal on top of the strap.
	const seal = new Mesh(new BoxGeometry(0.26, 0.02, 0.26), [
		new MeshPhysicalMaterial({ color: 0xc8_8c_2a, metalness: 0.7 }),
		new MeshPhysicalMaterial({ color: 0xc8_8c_2a, metalness: 0.7 }),
		paper({
			clearcoat: 0.5,
			emissive: 0x3a_22_04,
			emissiveIntensity: 0.3,
			map: sealTexture(font),
			metalness: 0.45,
			roughness: 0.35,
		}),
		new MeshPhysicalMaterial({ color: 0xc8_8c_2a }),
		new MeshPhysicalMaterial({ color: 0xc8_8c_2a, metalness: 0.7 }),
		new MeshPhysicalMaterial({ color: 0xc8_8c_2a, metalness: 0.7 }),
	]);
	seal.position.y = TOP + STRAP.t + 0.01;
	seal.rotation.y = 0.12;
	stack.add(seal);
	return stack;
}

/** One loose bill, curled along its length by `curl`. */
function looseBill(font, curl) {
	const geo = new PlaneGeometry(BILL.w, BILL.d, 32, 1);
	const pos = geo.getAttribute("position");
	for (let i = 0; i < pos.count; i += 1) {
		const x = pos.getX(i) / (BILL.w / 2);
		pos.setZ(i, curl * x * x);
	}
	geo.computeVertexNormals();
	const bill = new Mesh(
		geo,
		paper({ map: billTexture(font), side: DoubleSide })
	);
	// Lay it flat (the plane faces +z; the stack's top faces +y).
	bill.rotation.x = -Math.PI / 2;
	const holder = new Group();
	holder.add(bill);
	return holder;
}

export const mvmCashPack = {
	build(font) {
		const item = new Group();
		item.add(buildStack(font));
		// Two bills fluttering up out of the bundle.
		const left = looseBill(font, 0.2);
		left.scale.setScalar(0.6);
		left.position.set(-0.5, TOP + 0.42, -0.2);
		left.rotation.set(0.9, 0.5, 0.55);
		const right = looseBill(font, -0.16);
		right.scale.setScalar(0.5);
		right.position.set(0.52, TOP + 0.5, -0.32);
		right.rotation.set(0.5, -0.7, -0.6);
		item.add(left, right);
		return item;
	},
	fit: 0.84,
	glow: [120, 230, 110],
	overlay(ctx, at, size) {
		const s = size / 512;
		const [x1, y1] = at(new Vector3(-BILL.w / 2 + 0.1, TOP, BILL.d / 2));
		sparkle(ctx, x1, y1, 30 * s);
		const [x2, y2] = at(new Vector3(BILL.w / 2 - 0.12, TOP, BILL.d / 2));
		sparkle(ctx, x2, y2, 20 * s);
	},
	pose: { x: 0.5, y: -0.5, z: 0.08 },
};
