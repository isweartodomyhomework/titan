// The Horsemann Egg (titan#1049), built in code on the shared item stage
// (item-art-stage.js), a sibling of the Merasmus and Monoculus boss eggs.
//
//   shell  a big glossy egg, dark Halloween purple, painted like an Easter
//          egg: an orange zigzag band low down, a thin band near the top
//          and orange dots
//   face   a jack-o-lantern face carved through the shell (three-cornered
//          eyes and nose, a jagged grin) glowing orange from inside, with
//          glowing cracks running out of it
//   wisp   a little curl of green-purple ghost smoke rising from the top
//          crack, drawn over the render
import {
	Group,
	LatheGeometry,
	Mesh,
	MeshBasicMaterial,
	MeshPhysicalMaterial,
	SphereGeometry,
	Vector2,
	Vector3,
} from "three";
import {
	canvas2d,
	colorTexture,
	noise,
	normalFromHeight,
} from "./item-art-stage.js";

/** Egg half height and widest radius. */
const H = 1;
const R = 0.74;
/** Map size, and pixels per surface unit around the middle of the egg. */
const MW = 2048;
const MH = 1024;
const SX = MW / (2 * Math.PI * R);
const SY = MH / Math.PI;

/** The egg profile, bottom to top, wider below the middle. */
function profile() {
	const pts = [];
	const n = 120;
	for (let j = 0; j <= n; j += 1) {
		const t = (j / n) * Math.PI;
		const r = R * Math.sin(t) * (1 + 0.13 * Math.cos(t));
		pts.push(new Vector2(Math.max(r, 1e-4), -Math.cos(t) * H));
	}
	return pts;
}

/** Map pixel of a point on the front, in surface units from the middle. */
function px(x, y, cy = 0.5) {
	return [MW / 2 + x * SX, MH * cy - y * SY];
}

/** Runs `draw` with the canvas set to surface units on the front. */
function onFront(ctx, draw) {
	ctx.save();
	ctx.translate(MW / 2, MH * 0.45);
	ctx.scale(SX, -SY);
	draw();
	ctx.restore();
}

/** The carved face: eyes, nose and grin, as one path in surface units. */
function facePath() {
	const p = new Path2D();
	for (const s of [-1, 1]) {
		p.moveTo(s * 0.08, 0.1);
		p.lineTo(s * 0.36, 0.06);
		p.lineTo(s * 0.24, 0.34);
		p.closePath();
	}
	p.moveTo(-0.07, -0.04);
	p.lineTo(0.07, -0.04);
	p.lineTo(0, 0.07);
	p.closePath();
	// The grin: a wide crescent with two square teeth.
	const top = [
		[-0.44, -0.1],
		[-0.26, -0.2],
		[-0.16, -0.2],
		[-0.16, -0.13],
		[-0.06, -0.13],
		[-0.06, -0.21],
		[0.1, -0.21],
		[0.1, -0.13],
		[0.2, -0.13],
		[0.2, -0.2],
		[0.28, -0.2],
		[0.44, -0.1],
	];
	const bottom = [
		[0.36, -0.28],
		[0.2, -0.38],
		[0.12, -0.33],
		[0.04, -0.4],
		[-0.06, -0.4],
		[-0.12, -0.32],
		[-0.22, -0.38],
		[-0.36, -0.28],
	];
	[...top, ...bottom].forEach(([x, y], i) => {
		if (i === 0) {
			p.moveTo(x, y);
		} else {
			p.lineTo(x, y);
		}
	});
	p.closePath();
	return p;
}

/** Jagged cracks running out of the face, in surface units. */
const CRACKS = [
	[
		[-0.3, 0.3],
		[-0.36, 0.42],
		[-0.31, 0.5],
		[-0.4, 0.62],
	],
	[
		[0.22, 0.32],
		[0.18, 0.46],
		[0.26, 0.58],
		[0.2, 0.72],
		[0.27, 0.86],
		[0.22, 0.98],
	],
	[
		[0.42, -0.14],
		[0.55, -0.1],
		[0.62, -0.2],
		[0.76, -0.16],
	],
	[
		[-0.42, -0.2],
		[-0.54, -0.28],
		[-0.6, -0.22],
	],
];

function strokeCracks(ctx, width) {
	ctx.lineWidth = width;
	ctx.lineJoin = "miter";
	ctx.lineCap = "round";
	for (const crack of CRACKS) {
		ctx.beginPath();
		crack.forEach(([x, y], i) => {
			if (i === 0) {
				ctx.moveTo(x, y);
			} else {
				ctx.lineTo(x, y);
			}
		});
		ctx.stroke();
	}
}

/** A zigzag band all the way round at map row y. */
function zigzag(ctx, y, amp, teeth, width) {
	ctx.beginPath();
	for (let i = 0; i <= teeth * 2; i += 1) {
		const x = (i / (teeth * 2)) * MW;
		const yy = y + (i % 2 ? -amp : amp);
		if (i === 0) {
			ctx.moveTo(x, yy);
		} else {
			ctx.lineTo(x, yy);
		}
	}
	ctx.lineWidth = width;
	ctx.lineJoin = "miter";
	ctx.stroke();
}

/** Colour, height and glow maps for the shell. */
function shellMaps() {
	const [color, c] = canvas2d(MW, MH);
	const shade = c.createLinearGradient(0, 0, 0, MH);
	shade.addColorStop(0, "#4a2160");
	shade.addColorStop(0.5, "#3a1650");
	shade.addColorStop(1, "#1e0a2a");
	c.fillStyle = shade;
	c.fillRect(0, 0, MW, MH);
	// Painted speckle so the purple is not flat.
	const rand = noise(1049);
	for (let i = 0; i < 2600; i += 1) {
		c.fillStyle = `rgba(${rand() < 0.5 ? "90, 40, 120" : "20, 6, 30"}, 0.25)`;
		c.beginPath();
		c.arc(rand() * MW, rand() * MH, 2 + rand() * 6, 0, Math.PI * 2);
		c.fill();
	}
	const [height, hm] = canvas2d(MW, MH);
	hm.fillStyle = "#808080";
	hm.fillRect(0, 0, MW, MH);
	// The painted bands and dots, raised a hair.
	const paint = (ctx, band, dot) => {
		ctx.strokeStyle = band;
		zigzag(ctx, MH * 0.76, 26, 9, 34);
		ctx.strokeStyle = dot;
		ctx.lineWidth = 10;
		for (const y of [MH * 0.69, MH * 0.83]) {
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(MW, y);
			ctx.stroke();
		}
		ctx.strokeStyle = band;
		zigzag(ctx, MH * 0.16, 12, 14, 16);
		ctx.fillStyle = dot;
		for (let i = 0; i < 14; i += 1) {
			const x = ((i + 0.5) / 14) * MW;
			const y = MH * (i % 2 ? 0.27 : 0.1);
			const [fx] = px(0, 0);
			// Keep the dots off the face.
			if (Math.abs(x - fx) < SX * 0.55 && y > MH * 0.2) {
				continue;
			}
			ctx.beginPath();
			ctx.arc(x, y, 15, 0, Math.PI * 2);
			ctx.fill();
		}
	};
	paint(c, "#f08a1e", "#ffb347");
	hm.filter = "blur(2px)";
	paint(hm, "#9a9a9a", "#9a9a9a");
	// The face and cracks, cut in: dark and low.
	const [glowMap, g] = canvas2d(MW, MH);
	g.fillStyle = "#000";
	g.fillRect(0, 0, MW, MH);
	onFront(c, () => {
		// A burnt rim round the cuts.
		c.filter = "blur(6px)";
		c.strokeStyle = "rgba(20, 4, 10, 0.85)";
		c.lineWidth = 0.05;
		c.stroke(facePath());
		c.filter = "none";
		c.strokeStyle = "#1a0510";
		strokeCracks(c, 0.026);
		const fire = c.createRadialGradient(0, -0.05, 0.02, 0, -0.05, 0.5);
		fire.addColorStop(0, "#fff1a0");
		fire.addColorStop(0.45, "#ffb22a");
		fire.addColorStop(1, "#f0620a");
		c.fillStyle = fire;
		c.fill(facePath());
		c.strokeStyle = "#ffa21e";
		strokeCracks(c, 0.009);
	});
	hm.filter = "blur(3px)";
	onFront(hm, () => {
		hm.fillStyle = "#000";
		hm.fill(facePath());
		hm.strokeStyle = "#202020";
		strokeCracks(hm, 0.024);
	});
	hm.filter = "none";
	onFront(g, () => {
		g.filter = "blur(14px)";
		g.fillStyle = "#c8641a";
		g.fill(facePath());
		g.strokeStyle = "#a04a10";
		strokeCracks(g, 0.03);
		g.filter = "none";
		g.fillStyle = "#ffc060";
		g.fill(facePath());
		g.strokeStyle = "#ff9a30";
		strokeCracks(g, 0.01);
	});
	return {
		emissiveMap: colorTexture(glowMap),
		map: colorTexture(color),
		normalMap: normalFromHeight(height, 6, true),
	};
}

/** Where the smoke leaves the top crack, in model space. */
const SMOKE_FROM = new Vector3(0.08, 0.91, 0.27);

function buildEgg() {
	const egg = new Group();
	const shell = new Mesh(
		new LatheGeometry(profile(), 160, -Math.PI, Math.PI * 2),
		new MeshPhysicalMaterial({
			...shellMaps(),
			clearcoat: 0.8,
			clearcoatRoughness: 0.2,
			emissive: 0xff_ff_ff,
			emissiveIntensity: 1.3,
			metalness: 0,
			roughness: 0.5,
		})
	);
	// Room for the smoke above the egg when the picture is framed.
	const room = new Mesh(
		new SphereGeometry(0.2, 8, 6),
		new MeshBasicMaterial({ visible: false })
	);
	room.position.set(0.1, H + 0.55, 0);
	egg.add(shell, room);
	return egg;
}

/** One soft stroke of the wisp along a curve of points. */
function wispStroke(ctx, pts, width, color, blur) {
	ctx.filter = `blur(${blur}px)`;
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.beginPath();
	ctx.moveTo(pts[0][0], pts[0][1]);
	for (let i = 1; i < pts.length - 1; i += 1) {
		const mx = (pts[i][0] + pts[i + 1][0]) / 2;
		const my = (pts[i][1] + pts[i + 1][1]) / 2;
		ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my);
	}
	ctx.stroke();
}

export const horsemannEgg = {
	build: buildEgg,
	fit: 0.8,
	glow: [190, 120, 255],
	overlay(ctx, at, size) {
		const s = size / 512;
		const [x0, y0] = at(SMOKE_FROM);
		// A rising curl: up, over to the left, and back round.
		const curl = [
			[0, 0],
			[6, -24],
			[-6, -50],
			[-30, -66],
			[-46, -86],
			[-30, -110],
			[2, -112],
			[10, -94],
			[-6, -86],
		].map(([x, y]) => [x0 + x * s, y0 + y * s]);
		const side = [
			[4, -10],
			[22, -36],
			[34, -62],
			[24, -84],
			[36, -98],
		].map(([x, y]) => [x0 + x * s, y0 + y * s]);
		ctx.save();
		// Soft puffs along both curls, green near the egg and purple as the
		// smoke rises, then brighter cores on top.
		for (const [line, grow] of [
			[curl, 1],
			[side, 0.7],
		]) {
			for (let i = 0; i < line.length - 1; i += 1) {
				for (let f = 0; f < 1; f += 0.25) {
					const t = (i + f) / (line.length - 1);
					const x = line[i][0] + (line[i + 1][0] - line[i][0]) * f;
					const y = line[i][1] + (line[i + 1][1] - line[i][1]) * f;
					const r = (9 + 16 * t) * grow * s;
					const g = Math.round(230 - 160 * t);
					const color = `${Math.round(110 + 60 * t)}, ${g}, ${Math.round(170 + 70 * t)}`;
					const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
					puff.addColorStop(0, `rgba(${color}, 0.42)`);
					puff.addColorStop(1, `rgba(${color}, 0)`);
					ctx.fillStyle = puff;
					ctx.fillRect(x - r, y - r, r * 2, r * 2);
				}
			}
		}
		wispStroke(ctx, curl, 22 * s, "rgba(160, 80, 230, 0.4)", 9 * s);
		wispStroke(ctx, side, 14 * s, "rgba(160, 80, 230, 0.35)", 7 * s);
		wispStroke(ctx, curl, 10 * s, "rgba(120, 255, 170, 0.55)", 4 * s);
		wispStroke(ctx, side, 6 * s, "rgba(120, 255, 170, 0.45)", 3 * s);
		wispStroke(ctx, curl, 3 * s, "rgba(225, 255, 235, 0.7)", 2 * s);
		ctx.restore();
	},
	pose: { x: 0.12, y: 0.3, z: -0.14 },
};
