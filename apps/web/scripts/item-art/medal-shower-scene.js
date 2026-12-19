// The Medal Shower (titan#935), built in code on the shared item stage
// (item-art-stage.js).
//
//   medal    a big gold XP medal on a red, white and blue ribbon: a raised
//            star, a rim and "XP" in the display font
//   shower   six smaller medals tumbling down around it, with the confetti
//            the floor badges pop with in game
//
// 2D touches: a few sparkles and soft streaks behind the falling medals.
import {
	BoxGeometry,
	CircleGeometry,
	CylinderGeometry,
	DoubleSide,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	TorusGeometry,
	Vector3,
} from "three";
import {
	canvas2d,
	colorTexture,
	noise,
	normalFromHeight,
	sparkle,
} from "./item-art-stage.js";

/** The big medal: disc radius and thickness. */
const MEDAL = { r: 0.42, t: 0.07 };
const PALETTE = [0xd0_3a_32, 0xf2_b8_3a, 0x4f_86_c0, 0x6c_b8_4a, 0xe8_6a_b0];

/** Where the small medals fall (x, y, z, scale, spin seed). */
const SHOWER = [
	[-0.78, 0.78, -0.2, 0.42, 1],
	[0.74, 0.92, -0.3, 0.36, 2],
	[-0.95, -0.25, 0.1, 0.38, 3],
	[0.86, -0.12, 0.05, 0.44, 4],
	[-0.5, -0.92, 0.2, 0.34, 5],
	[0.46, -0.9, -0.1, 0.32, 6],
];

const paint = (color, extra = {}) =>
	new MeshPhysicalMaterial({
		clearcoat: 0.5,
		clearcoatRoughness: 0.3,
		color,
		roughness: 0.45,
		...extra,
	});

const gold = paint(0xf2_bc_44, {
	emissive: 0x5a_34_04,
	emissiveIntensity: 0.25,
	metalness: 0.85,
	roughness: 0.28,
});

/** A five-point star path centred on (x, y). */
function star(c, x, y, outer, inner) {
	c.beginPath();
	for (let i = 0; i < 10; i += 1) {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const r = i % 2 ? inner : outer;
		c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
	}
	c.closePath();
}

/** The medal face: gold, a raised rim ring and star, "XP" across the star. */
function faceTextures(font) {
	const s = 512;
	const draw = (g, base, raised, text) => {
		g.fillStyle = base;
		g.fillRect(0, 0, s, s);
		g.strokeStyle = raised;
		g.lineWidth = s * 0.05;
		g.beginPath();
		g.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2);
		g.stroke();
		g.fillStyle = raised;
		star(g, s / 2, s / 2 + s * 0.02, s * 0.33, s * 0.14);
		g.fill();
		g.fillStyle = text;
		g.textAlign = "center";
		g.textBaseline = "middle";
		g.font = `${s * 0.2}px ${font || "sans-serif"}`;
		g.fillText("XP", s / 2, s / 2 + s * 0.04, s * 0.5);
	};
	const [color, c] = canvas2d(s, s);
	const shine = c.createRadialGradient(
		s * 0.38,
		s * 0.34,
		0,
		s / 2,
		s / 2,
		s * 0.6
	);
	shine.addColorStop(0, "#ffe9a8");
	shine.addColorStop(1, "#d99a2a");
	draw(c, shine, "#f6cf62", "#8a4f0c");
	const [height, h] = canvas2d(s, s);
	draw(h, "#606060", "#d8d8d8", "#ffffff");
	return {
		map: colorTexture(color),
		normalMap: normalFromHeight(height, 6),
	};
}

/** Ribbon cloth: red, white and blue stripes. */
function ribbonTexture() {
	const [canvas, c] = canvas2d(128, 256);
	const stripes = ["#c8352e", "#f4e4bf", "#3a64b0", "#f4e4bf", "#c8352e"];
	stripes.forEach((color, i) => {
		c.fillStyle = color;
		c.fillRect((i * 128) / stripes.length, 0, 128 / stripes.length + 1, 256);
	});
	return colorTexture(canvas);
}

function buildMedal(face, cloth, withRibbon) {
	const medal = new Group();
	const disc = new Mesh(
		new CylinderGeometry(MEDAL.r, MEDAL.r, MEDAL.t, 72),
		gold
	);
	disc.rotation.x = Math.PI / 2;
	medal.add(disc);
	const faceMat = paint(0xff_ff_ff, {
		...face,
		metalness: 0.75,
		roughness: 0.3,
	});
	for (const side of [1, -1]) {
		const f = new Mesh(new CircleGeometry(MEDAL.r * 0.97, 72), faceMat);
		f.position.z = (side * MEDAL.t) / 2 + side * 0.002;
		f.rotation.y = side > 0 ? 0 : Math.PI;
		medal.add(f);
	}
	const rim = new Mesh(new TorusGeometry(MEDAL.r, 0.035, 16, 72), gold);
	medal.add(rim);
	// The loop on top and the ribbon in a V above it.
	const loop = new Mesh(new TorusGeometry(0.07, 0.022, 12, 32), gold);
	loop.position.y = MEDAL.r + 0.07;
	medal.add(loop);
	if (withRibbon) {
		const strip = paint(0xff_ff_ff, {
			clearcoat: 0.2,
			map: cloth,
			roughness: 0.7,
			side: DoubleSide,
		});
		for (const side of [-1, 1]) {
			const band = new Mesh(new BoxGeometry(0.24, 0.62, 0.015), strip);
			band.position.set(side * 0.13, MEDAL.r + 0.36, -0.03);
			band.rotation.z = side * 0.32;
			medal.add(band);
		}
	}
	return medal;
}

function buildConfetti() {
	const bits = new Group();
	const rand = noise(935);
	const strip = new CylinderGeometry(1, 1, 1, 4, 1);
	for (let i = 0; i < 34; i += 1) {
		const piece = new Mesh(
			strip,
			paint(PALETTE[Math.floor(rand() * PALETTE.length)], {
				side: DoubleSide,
			})
		);
		const size = 0.035 + rand() * 0.02;
		piece.scale.set(size * 0.6, 0.008, size * 1.6);
		const a = rand() * Math.PI * 2;
		const d = 0.6 + rand() * 0.55;
		piece.position.set(
			Math.cos(a) * d,
			Math.sin(a) * d * 0.95,
			-0.2 + rand() * 0.3
		);
		piece.rotation.set(rand() * 6.3, rand() * 6.3, rand() * 6.3);
		bits.add(piece);
	}
	return bits;
}

export const medalShower = {
	build(font) {
		const item = new Group();
		const face = faceTextures(font);
		const cloth = ribbonTexture();
		item.add(buildMedal(face, cloth, true));
		for (const [x, y, z, s, seed] of SHOWER) {
			const rand = noise(seed * 97);
			const small = buildMedal(face, cloth, false);
			small.scale.setScalar(s);
			small.position.set(x, y, z);
			small.rotation.set(
				(rand() - 0.5) * 1.6,
				(rand() - 0.5) * 1.4,
				(rand() - 0.5) * 1.2
			);
			item.add(small);
		}
		item.add(buildConfetti());
		return item;
	},
	fit: 0.86,
	glow: [255, 204, 96],
	overlay(ctx, at, size) {
		const s = size / 512;
		const [x, y] = at(new Vector3(-0.2, 0.18, MEDAL.t));
		sparkle(ctx, x, y, 24 * s);
		const [x2, y2] = at(new Vector3(0.86, -0.12, 0.2));
		sparkle(ctx, x2, y2, 14 * s);
		const [x3, y3] = at(new Vector3(-0.78, 0.78, 0));
		sparkle(ctx, x3, y3, 12 * s);
	},
	pose: { x: 0.12, y: -0.32, z: 0.06 },
	underlay(ctx, at, size) {
		// Soft streaks above each falling medal.
		ctx.save();
		ctx.lineCap = "round";
		for (const [x, y, z, s] of SHOWER) {
			const [hx, hy] = at(new Vector3(x, y + s * 0.5, z));
			const [tx, ty] = at(new Vector3(x - 0.04, y + s * 0.5 + 0.26, z));
			const g = ctx.createLinearGradient(hx, hy, tx, ty);
			g.addColorStop(0, "rgba(255, 230, 150, 0.45)");
			g.addColorStop(1, "rgba(255, 230, 150, 0)");
			ctx.strokeStyle = g;
			ctx.lineWidth = size * 0.022 * s * 2;
			ctx.beginPath();
			ctx.moveTo(hx, hy);
			ctx.lineTo(tx, ty);
			ctx.stroke();
		}
		ctx.restore();
	},
};
