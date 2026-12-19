// The MvM Tour Ticket (titan#1074), built in code on the shared item stage
// (item-art-stage.js): a Mann vs. Machine mission ticket in the shape of the
// other tickets (notched corners, scalloped ends), cut from painted steel.
//
//   face   gunmetal slate with a gold trim line, a gold gear with a robot's
//          two glowing eyes in it, MVM in the display font, TOUR TICKET
//          under it and a strip of hazard stripes
//   stub   past a row of perforation holes, hazard yellow with ONE TOUR up
//          the stub and a small gear
//
// Laid back and rising to the right like the Encore Ticket, with two
// sparkles.
import {
	ExtrudeGeometry,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	Shape,
	Vector3,
} from "three";
import { canvas2d, colorTexture, sparkle } from "./item-art-stage.js";

/** Ticket proportions, like the Encore Ticket (width 2, centred). */
const TICKET = {
	bevel: 0.016,
	bite: 0.13,
	half: 0.03,
	hh: 0.5,
	hw: 1,
	notch: 0.055,
	notches: 3,
	/** Where the perforation splits the stub off (x). */
	perf: 0.56,
};

const SLATE = "#2e3d4f";
const SLATE_DEEP = "#18212c";
const GOLD = "#f0bd4f";
const HAZARD = "#f2b632";
const INK = "#1a1c20";

/** The ticket outline: corner bites and notched ends. */
function outline() {
	const { bite, hh, hw, notch, notches } = TICKET;
	const span = 2 * (hh - bite);
	const ys = Array.from(
		{ length: notches },
		(_, i) => -hh + bite + (span * (i + 1)) / (notches + 1)
	);
	const s = new Shape();
	s.moveTo(-hw + bite, -hh);
	s.lineTo(hw - bite, -hh);
	s.absarc(hw, -hh, bite, Math.PI, Math.PI / 2, true);
	for (const y of ys) {
		s.lineTo(hw, y - notch);
		s.absarc(hw, y, notch, -Math.PI / 2, Math.PI / 2, true);
	}
	s.lineTo(hw, hh - bite);
	s.absarc(hw, hh, bite, -Math.PI / 2, Math.PI, true);
	s.lineTo(-hw + bite, hh);
	s.absarc(-hw, hh, bite, 0, -Math.PI / 2, true);
	for (const y of [...ys].reverse()) {
		s.lineTo(-hw, y + notch);
		s.absarc(-hw, y, notch, Math.PI / 2, -Math.PI / 2, true);
	}
	s.lineTo(-hw, -hh + bite);
	s.absarc(-hw, -hh, bite, Math.PI / 2, 0, true);
	return s;
}

/** A gear of `teeth` teeth round (x, y), outer radius r. */
function gear(c, x, y, r, teeth) {
	c.beginPath();
	for (let i = 0; i < teeth * 2; i += 1) {
		const a0 = (i / (teeth * 2)) * Math.PI * 2;
		const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
		c.arc(x, y, i % 2 ? r * 0.8 : r, a0, a1);
	}
	c.closePath();
}

/** Diagonal hazard stripes filling the box (x, y, w, h). */
function hazard(c, x, y, w, h, step) {
	c.save();
	c.beginPath();
	c.rect(x, y, w, h);
	c.clip();
	c.fillStyle = HAZARD;
	c.fillRect(x, y, w, h);
	c.fillStyle = INK;
	for (let sx = x - h; sx < x + w; sx += step * 2) {
		c.beginPath();
		c.moveTo(sx, y + h);
		c.lineTo(sx + step, y + h);
		c.lineTo(sx + step + h, y);
		c.lineTo(sx + h, y);
		c.closePath();
		c.fill();
	}
	c.restore();
}

/** The printed face, `w` x `w / 2`, mapped over the whole ticket. */
function faceTexture(font) {
	const w = 1024;
	const h = 512;
	const [canvas, c] = canvas2d(w, h);
	const k = w / 2;
	const px = (x) => (x + TICKET.hw) * k;
	const shade = c.createLinearGradient(0, 0, w, h);
	shade.addColorStop(0, "#3c4f64");
	shade.addColorStop(0.55, SLATE);
	shade.addColorStop(1, SLATE_DEEP);
	c.fillStyle = shade;
	c.fillRect(0, 0, w, h);
	// Brushed steel streaks.
	c.strokeStyle = "rgba(255, 255, 255, 0.035)";
	c.lineWidth = 2;
	for (let y = 0; y < h; y += 6) {
		c.beginPath();
		c.moveTo(0, y);
		c.lineTo(w, y + 10);
		c.stroke();
	}
	// The stub, hazard yellow, with ONE TOUR up it and a small gear.
	const perf = px(TICKET.perf);
	c.fillStyle = HAZARD;
	c.fillRect(perf, 0, w - perf, h);
	c.fillStyle = INK;
	gear(c, perf + (w - perf) / 2, 92, 30, 8);
	c.fill();
	c.fillStyle = HAZARD;
	c.beginPath();
	c.arc(perf + (w - perf) / 2, 92, 11, 0, Math.PI * 2);
	c.fill();
	c.save();
	c.translate(perf + (w - perf) / 2 + 6, h / 2 + 50);
	c.rotate(-Math.PI / 2);
	c.fillStyle = INK;
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.font = `40px ${font || "sans-serif"}`;
	c.fillText("ONE TOUR", 0, 0, 250);
	c.restore();
	// Perforation holes.
	c.fillStyle = SLATE_DEEP;
	for (let y = 34; y < h - 20; y += 30) {
		c.beginPath();
		c.arc(perf, y, 6, 0, Math.PI * 2);
		c.fill();
	}
	// Gold trim line with clipped corners round the main part.
	const inset = 48;
	const cut = 36;
	const right = perf - 30;
	c.strokeStyle = GOLD;
	c.lineWidth = 7;
	c.beginPath();
	c.moveTo(inset + cut, inset);
	c.lineTo(right - cut, inset);
	c.lineTo(right, inset + cut);
	c.lineTo(right, h - inset - cut);
	c.lineTo(right - cut, h - inset);
	c.lineTo(inset + cut, h - inset);
	c.lineTo(inset, h - inset - cut);
	c.lineTo(inset, inset + cut);
	c.closePath();
	c.stroke();
	// Rivets in the trim corners.
	c.fillStyle = "#a9b6c4";
	for (const [x, y] of [
		[inset + 30, inset + 30],
		[right - 30, inset + 30],
		[inset + 30, h - inset - 30],
		[right - 30, h - inset - 30],
	]) {
		c.beginPath();
		c.arc(x, y, 7, 0, Math.PI * 2);
		c.fill();
	}
	// The emblem: a gold gear with a robot's two glowing eyes.
	const ex = 205;
	const ey = h / 2;
	c.fillStyle = GOLD;
	gear(c, ex, ey, 112, 12);
	c.fill();
	c.fillStyle = SLATE_DEEP;
	c.beginPath();
	c.arc(ex, ey, 70, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = "#ffd75a";
	c.shadowColor = "rgba(255, 200, 60, 0.9)";
	c.shadowBlur = 18;
	c.fillRect(ex - 44, ey - 16, 32, 22);
	c.fillRect(ex + 12, ey - 16, 32, 22);
	c.shadowBlur = 0;
	c.fillStyle = "#5b6a7a";
	c.fillRect(ex - 34, ey + 26, 68, 10);
	// MVM and TOUR TICKET.
	const tx = (330 + right) / 2;
	c.textAlign = "center";
	c.textBaseline = "middle";
	c.fillStyle = GOLD;
	c.font = `150px ${font || "sans-serif"}`;
	c.fillText("MVM", tx, 212, right - 360);
	c.fillStyle = "#e4eaf1";
	c.font = `44px ${font || "sans-serif"}`;
	c.fillText("TOUR TICKET", tx, 312, right - 360);
	hazard(c, 330, 362, right - 360, 34, 20);
	return colorTexture(canvas);
}

function buildTicket(font) {
	const { bevel, half, hh, hw } = TICKET;
	const geo = new ExtrudeGeometry(outline(), {
		bevelEnabled: true,
		bevelSegments: 4,
		bevelSize: bevel,
		bevelThickness: bevel,
		curveSegments: 24,
		depth: half * 2,
		steps: 1,
	});
	geo.translate(0, 0, -half);
	// Map the faces straight over the ticket's x/y.
	const pos = geo.getAttribute("position");
	const uv = geo.getAttribute("uv");
	for (let i = 0; i < uv.count; i += 1) {
		uv.setXY(i, (pos.getX(i) + hw) / (2 * hw), (pos.getY(i) + hh) / (2 * hh));
	}
	const face = new MeshPhysicalMaterial({
		clearcoat: 0.8,
		clearcoatRoughness: 0.2,
		map: faceTexture(font),
		metalness: 0.35,
		roughness: 0.4,
	});
	const edge = new MeshPhysicalMaterial({
		clearcoat: 0.4,
		color: 0x3a_46_54,
		metalness: 0.7,
		roughness: 0.35,
	});
	const ticket = new Group();
	ticket.add(new Mesh(geo, [face, edge]));
	return ticket;
}

export const mvmTourTicket = {
	build: buildTicket,
	fit: 0.82,
	glow: [255, 196, 80],
	overlay(ctx, at, size) {
		const s = size / 512;
		const [x1, y1] = at(new Vector3(-0.78, 0.3, TICKET.half));
		sparkle(ctx, x1, y1, 30 * s);
		const [x2, y2] = at(new Vector3(0.5, -0.36, TICKET.half));
		sparkle(ctx, x2, y2, 20 * s);
	},
	pose: { x: -0.62, y: -0.18, z: 0.36 },
};
