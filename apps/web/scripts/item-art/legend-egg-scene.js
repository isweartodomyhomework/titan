// The seven Legend Eggs (titan#1075), one per legend of Defeat the 7
// Legends, built in code on the shared item stage (item-art-stage.js) as
// siblings of the Horsemann Egg (horsemann-egg-scene.js): the same glossy
// egg, pose and lighting, painted in each legend's team colours.
//
//   shell    a team-coloured egg (RED or BLU) with a painted zigzag band
//            low down and a thin band near the top
//   emblem   the legend's class sign painted big on the front: Medic cross
//            (I), ammo belt (II), rocket (III), flame (IV), crosshair (V),
//            wrench (VI) and a balaclava (VII); the roster itself stays data
//   numeral  the legend's Roman numeral in raised gold under the emblem
//   cracks   hatching cracks at the top, lit from inside
//
// 2D touches: a burst of light and a sparkle where the top crack opens.
import {
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	Vector2,
	Vector3,
} from "three";
import {
	canvas2d,
	colorTexture,
	noise,
	normalFromHeight,
	sparkle,
} from "./item-art-stage.js";

/** Egg half height and widest radius, as the Horsemann Egg. */
const H = 1;
const R = 0.74;
const MW = 2048;
const MH = 1024;
const SX = MW / (2 * Math.PI * R);
const SY = MH / Math.PI;

const TEAMS = {
	blu: {
		band: "#efe2c2",
		crack: "#a8e4ff",
		deep: "#223a4e",
		glow: [110, 175, 255],
		mid: "#4a7592",
		speck: ["110, 150, 180", "20, 34, 48"],
		top: "#6a95b2",
	},
	red: {
		band: "#f2c25a",
		crack: "#ffd27a",
		deep: "#561617",
		glow: [255, 140, 90],
		mid: "#9c3134",
		speck: ["200, 80, 80", "50, 10, 12"],
		top: "#b8443f",
	},
};

const GOLD = "#f2c25a";
/** The pose turns the egg a little: shift the front art to face the camera. */
const FX = -0.21;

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

/** Runs `draw` with the canvas set to surface units on the front (y up). */
function onFront(ctx, draw) {
	ctx.save();
	ctx.translate(MW / 2 + FX * SX, MH * 0.45);
	ctx.scale(SX, -SY);
	draw();
	ctx.restore();
}

/** A path from [x, y] points. */
function poly(points) {
	const p = new Path2D();
	points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
	p.closePath();
	return p;
}

/** Hatching cracks across the top, in surface units. */
const CRACKS = [
	[
		[-0.42, 0.62],
		[-0.3, 0.7],
		[-0.18, 0.64],
		[-0.06, 0.76],
		[0.06, 0.7],
		[0.18, 0.8],
		[0.3, 0.72],
		[0.44, 0.78],
	],
	[
		[0.06, 0.7],
		[0.1, 0.86],
		[0.04, 0.98],
	],
	[
		[-0.3, 0.7],
		[-0.36, 0.84],
	],
	[
		[0.44, 0.78],
		[0.56, 0.7],
	],
];

function strokeCracks(ctx, width) {
	ctx.lineWidth = width;
	ctx.lineJoin = "miter";
	ctx.lineCap = "round";
	for (const crack of CRACKS) {
		ctx.beginPath();
		crack.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
		ctx.stroke();
	}
}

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

/**
 * The class emblems, drawn in surface units round (0, 0) on the front, about
 * 0.8 units across. `c` is the context, `hm` true when drawing the height map
 * (fill everything raised).
 */
const EMBLEMS = {
	engineer(c, hm) {
		c.rotate(-0.75);
		c.scale(1.15, 1.15);
		c.fillStyle = hm ? "#b0b0b0" : "#cfd3d8";
		c.strokeStyle = hm ? "#b0b0b0" : "#3a3f45";
		c.lineWidth = 0.025;
		// Handle with a grip, and an open jaw at each end.
		const handle = new Path2D();
		handle.roundRect(-0.06, -0.34, 0.12, 0.62, 0.05);
		c.fill(handle);
		c.stroke(handle);
		for (const [y, open] of [
			[0.32, 1],
			[-0.38, -1],
		]) {
			const head = new Path2D();
			head.arc(0, y, 0.15, 0, Math.PI * 2);
			c.fill(head);
			c.stroke(head);
			c.fillStyle = hm ? "#808080" : TEAMS.red.mid;
			c.fill(
				poly([
					[-0.06, y + open * 0.02],
					[0.06, y + open * 0.02],
					[0.08, y + open * 0.2],
					[-0.08, y + open * 0.2],
				])
			);
			c.fillStyle = hm ? "#b0b0b0" : "#cfd3d8";
		}
		if (!hm) {
			c.fillStyle = "#8e959c";
			c.fillRect(-0.06, -0.16, 0.12, 0.26);
		}
	},
	heavy(c, hm) {
		c.rotate(-0.5);
		c.fillStyle = hm ? "#a0a0a0" : "#4a3220";
		c.fillRect(-0.95, -0.08, 1.9, 0.16);
		for (let x = -0.88; x <= 0.9; x += 0.13) {
			c.fillStyle = hm ? "#c0c0c0" : "#d9a441";
			c.fillRect(x - 0.04, -0.02, 0.08, 0.2);
			c.fillStyle = hm ? "#d0d0d0" : "#c06a2a";
			c.beginPath();
			c.moveTo(x - 0.04, 0.18);
			c.quadraticCurveTo(x - 0.04, 0.3, x, 0.32);
			c.quadraticCurveTo(x + 0.04, 0.3, x + 0.04, 0.18);
			c.fill();
		}
		if (!hm) {
			c.fillStyle = "rgba(0, 0, 0, 0.35)";
			c.fillRect(-0.95, -0.08, 1.9, 0.03);
		}
	},
	medic(c, hm) {
		c.fillStyle = hm ? "#b0b0b0" : "#f3e9d2";
		c.beginPath();
		c.arc(0, 0, 0.33, 0, Math.PI * 2);
		c.fill();
		if (!hm) {
			c.strokeStyle = GOLD;
			c.lineWidth = 0.03;
			c.beginPath();
			c.arc(0, 0, 0.29, 0, Math.PI * 2);
			c.stroke();
		}
		c.fillStyle = hm ? "#c8c8c8" : "#b8383b";
		c.fillRect(-0.075, -0.22, 0.15, 0.44);
		c.fillRect(-0.22, -0.075, 0.44, 0.15);
	},
	pyro(c, hm) {
		const flame = (s, color) => {
			c.save();
			c.scale(s, s);
			c.fillStyle = hm ? "#b8b8b8" : color;
			c.beginPath();
			c.moveTo(0, -0.34);
			c.bezierCurveTo(0.3, -0.34, 0.34, -0.04, 0.2, 0.12);
			c.bezierCurveTo(0.22, 0.02, 0.14, -0.04, 0.1, -0.02);
			c.bezierCurveTo(0.2, 0.16, 0.08, 0.3, 0.02, 0.42);
			c.bezierCurveTo(0.0, 0.26, -0.1, 0.18, -0.14, 0.12);
			c.bezierCurveTo(-0.14, 0.2, -0.18, 0.24, -0.24, 0.28);
			c.bezierCurveTo(-0.36, 0.06, -0.3, -0.34, 0, -0.34);
			c.fill();
			c.restore();
		};
		flame(1.05, "#ff7a1a");
		if (!hm) {
			c.translate(0, -0.06);
			flame(0.68, "#ffc23a");
			c.translate(0, -0.04);
			flame(0.36, "#fff1b0");
		}
	},
	sniper(c, hm) {
		const ink = hm ? "#b8b8b8" : "#f0e2c2";
		c.strokeStyle = ink;
		c.lineWidth = 0.05;
		c.beginPath();
		c.arc(0, 0, 0.3, 0, Math.PI * 2);
		c.stroke();
		c.lineWidth = 0.03;
		c.beginPath();
		c.arc(0, 0, 0.17, 0, Math.PI * 2);
		c.stroke();
		c.fillStyle = ink;
		for (let i = 0; i < 4; i += 1) {
			c.save();
			c.rotate((i * Math.PI) / 2);
			c.fillRect(-0.02, 0.07, 0.04, 0.34);
			c.restore();
		}
		c.fillStyle = hm ? "#c8c8c8" : "#d0302a";
		c.beginPath();
		c.arc(0, 0, 0.04, 0, Math.PI * 2);
		c.fill();
	},
	soldier(c, hm) {
		c.rotate(-0.55);
		const body = hm ? "#b0b0b0" : "#e9dcc2";
		c.fillStyle = hm ? "#a0a0a0" : "#3e444b";
		// Fins.
		c.fill(
			poly([
				[-0.08, -0.22],
				[-0.2, -0.38],
				[-0.08, -0.32],
			])
		);
		c.fill(
			poly([
				[0.08, -0.22],
				[0.2, -0.38],
				[0.08, -0.32],
			])
		);
		c.fillStyle = body;
		c.fillRect(-0.09, -0.34, 0.18, 0.5);
		c.fillStyle = hm ? "#c0c0c0" : "#8e959c";
		c.beginPath();
		c.moveTo(-0.09, 0.16);
		c.quadraticCurveTo(-0.08, 0.34, 0, 0.42);
		c.quadraticCurveTo(0.08, 0.34, 0.09, 0.16);
		c.fill();
		if (!hm) {
			c.fillStyle = TEAMS.red.mid;
			c.fillRect(-0.09, -0.06, 0.18, 0.06);
			c.fillRect(-0.09, 0.06, 0.18, 0.03);
			// Exhaust.
			c.fillStyle = "#ffb03a";
			c.beginPath();
			c.moveTo(-0.07, -0.34);
			c.quadraticCurveTo(0, -0.56, 0.07, -0.34);
			c.fill();
		}
	},
	spy(c, hm) {
		c.fillStyle = hm ? "#b0b0b0" : "#1e2a44";
		c.beginPath();
		c.ellipse(0, 0.02, 0.25, 0.33, 0, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = hm ? "#707070" : "#d99a72";
		for (const s of [-1, 1]) {
			c.beginPath();
			c.ellipse(s * 0.1, 0.08, 0.075, 0.045, s * -0.25, 0, Math.PI * 2);
			c.fill();
		}
		c.beginPath();
		c.ellipse(0, -0.14, 0.08, 0.035, 0, 0, Math.PI * 2);
		c.fill();
		if (!hm) {
			// Brows and pupils.
			c.strokeStyle = "#1e2a44";
			c.lineWidth = 0.025;
			for (const s of [-1, 1]) {
				c.beginPath();
				c.moveTo(s * 0.04, 0.13);
				c.lineTo(s * 0.17, 0.11);
				c.stroke();
				c.fillStyle = "#2a1a10";
				c.beginPath();
				c.arc(s * 0.09, 0.075, 0.018, 0, Math.PI * 2);
				c.fill();
			}
		}
	},
};

/** Colour, height and glow maps for one egg. */
function shellMaps(legend, font) {
	const team = TEAMS[legend.team];
	const [color, c] = canvas2d(MW, MH);
	const shade = c.createLinearGradient(0, 0, 0, MH);
	shade.addColorStop(0, team.top);
	shade.addColorStop(0.5, team.mid);
	shade.addColorStop(1, team.deep);
	c.fillStyle = shade;
	c.fillRect(0, 0, MW, MH);
	const rand = noise(1075 + legend.slot);
	for (let i = 0; i < 2600; i += 1) {
		c.fillStyle = `rgba(${rand() < 0.5 ? team.speck[0] : team.speck[1]}, 0.22)`;
		c.beginPath();
		c.arc(rand() * MW, rand() * MH, 2 + rand() * 6, 0, Math.PI * 2);
		c.fill();
	}
	const [height, hm] = canvas2d(MW, MH);
	hm.fillStyle = "#808080";
	hm.fillRect(0, 0, MW, MH);
	const bands = (ctx, band) => {
		ctx.strokeStyle = band;
		zigzag(ctx, MH * 0.8, 24, 9, 32);
		ctx.lineWidth = 10;
		for (const y of [MH * 0.73, MH * 0.87]) {
			ctx.beginPath();
			ctx.moveTo(0, y);
			ctx.lineTo(MW, y);
			ctx.stroke();
		}
		ctx.lineWidth = 12;
		ctx.beginPath();
		ctx.moveTo(0, MH * 0.13);
		ctx.lineTo(MW, MH * 0.13);
		ctx.stroke();
	};
	bands(c, team.band);
	hm.filter = "blur(2px)";
	bands(hm, "#9a9a9a");
	hm.filter = "none";

	// The emblem, centred a little above the middle.
	const draw = EMBLEMS[legend.className];
	onFront(c, () => {
		c.translate(0, 0.2);
		c.save();
		c.filter = "blur(4px)";
		c.translate(0.015, -0.02);
		c.globalAlpha = 0.35;
		draw(c, true);
		c.restore();
		draw(c, false);
	});
	hm.filter = "blur(2px)";
	onFront(hm, () => {
		hm.translate(0, 0.2);
		draw(hm, true);
	});
	hm.filter = "none";

	// The numeral in raised gold under the emblem, kept square on the shell.
	const numeral = (ctx, fill, stroke) => {
		onFront(ctx, () => {
			ctx.translate(0, -0.44);
			const F = 400;
			ctx.scale(1 / F, -1 / F);
			ctx.font = `${0.36 * F}px ${font || "sans-serif"}`;
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			if (stroke) {
				ctx.lineWidth = 0.035 * F;
				ctx.lineJoin = "round";
				ctx.strokeStyle = stroke;
				ctx.strokeText(legend.numeral, 0, 0, 0.8 * F);
			}
			ctx.fillStyle = fill;
			ctx.fillText(legend.numeral, 0, 0, 0.8 * F);
		});
	};
	numeral(c, GOLD, "#2a1208");
	hm.filter = "blur(2px)";
	numeral(hm, "#c8c8c8", "#a8a8a8");
	hm.filter = "none";

	// The cracks, cut in and lit from inside.
	const [glowMap, g] = canvas2d(MW, MH);
	g.fillStyle = "#000";
	g.fillRect(0, 0, MW, MH);
	onFront(c, () => {
		c.strokeStyle = "#160608";
		strokeCracks(c, 0.04);
		c.strokeStyle = team.crack;
		strokeCracks(c, 0.018);
	});
	onFront(hm, () => {
		hm.strokeStyle = "#202020";
		strokeCracks(hm, 0.026);
	});
	onFront(g, () => {
		g.filter = "blur(12px)";
		g.strokeStyle = team.crack;
		g.globalAlpha = 0.8;
		strokeCracks(g, 0.05);
		g.filter = "none";
		g.globalAlpha = 1;
		strokeCracks(g, 0.018);
		if (legend.className === "pyro") {
			g.translate(0, 0.2);
			g.globalAlpha = 0.35;
			EMBLEMS.pyro(g, false);
		}
	});
	return {
		emissiveMap: colorTexture(glowMap),
		map: colorTexture(color),
		normalMap: normalFromHeight(height, 6, true),
	};
}

/** Where the top crack opens, in model space. */
const BURST = new Vector3(-0.08, 0.93, 0.27);

/** The item for one legend: { slot, numeral, team, className }. */
export function legendEgg(legend) {
	const team = TEAMS[legend.team];
	return {
		build(font) {
			return new Mesh(
				new LatheGeometry(profile(), 160, -Math.PI, Math.PI * 2),
				new MeshPhysicalMaterial({
					...shellMaps(legend, font),
					clearcoat: 0.8,
					clearcoatRoughness: 0.2,
					emissive: 0xff_ff_ff,
					emissiveIntensity: 1.2,
					metalness: 0,
					roughness: 0.5,
				})
			);
		},
		fit: 0.78,
		glow: team.glow,
		overlay(ctx, at, size) {
			const s = size / 512;
			const [x, y] = at(BURST);
			const [r, gg, b] = team.glow;
			const light = ctx.createRadialGradient(x, y, 0, x, y, 70 * s);
			light.addColorStop(0, `rgba(${r}, ${gg}, ${b}, 0.55)`);
			light.addColorStop(1, `rgba(${r}, ${gg}, ${b}, 0)`);
			ctx.save();
			ctx.globalCompositeOperation = "lighter";
			ctx.fillStyle = light;
			ctx.fillRect(x - 70 * s, y - 70 * s, 140 * s, 140 * s);
			ctx.restore();
			sparkle(ctx, x, y - 8 * s, 30 * s);
		},
		pose: { x: 0.12, y: 0.3, z: -0.14 },
	};
}

export const legendEgg1 = legendEgg({
	className: "medic",
	numeral: "I",
	slot: 1,
	team: "red",
});
export const legendEgg2 = legendEgg({
	className: "heavy",
	numeral: "II",
	slot: 2,
	team: "blu",
});
export const legendEgg3 = legendEgg({
	className: "soldier",
	numeral: "III",
	slot: 3,
	team: "red",
});
export const legendEgg4 = legendEgg({
	className: "pyro",
	numeral: "IV",
	slot: 4,
	team: "red",
});
export const legendEgg5 = legendEgg({
	className: "sniper",
	numeral: "V",
	slot: 5,
	team: "blu",
});
export const legendEgg6 = legendEgg({
	className: "engineer",
	numeral: "VI",
	slot: 6,
	team: "red",
});
export const legendEgg7 = legendEgg({
	className: "spy",
	numeral: "VII",
	slot: 7,
	team: "blu",
});
