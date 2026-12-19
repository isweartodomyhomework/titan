// The face of the Encore Ticket (titan#928) for encore-ticket-scene.js: the
// ticket's proportions and outline-following canvas maps (colour, normal,
// roughness/metalness and glow), drawn with the 2D canvas.
import { CanvasTexture, NoColorSpace, SRGBColorSpace } from "three";

/** Ticket proportions (width 2, centred on the origin). */
export const TICKET = {
	/** Half the thickness. */
	half: 0.045,
	/** Half width and half height. */
	hh: 0.5,
	hw: 1,
	/** Corner bite radius. */
	bite: 0.13,
	/** Notches on each short end: radius and count. */
	notch: 0.055,
	notches: 3,
	/** Where the perforation splits the stub off (x). */
	perf: 0.56,
	/** Bend radius: the ends curl back a little. */
	bend: 2.4,
};

/** Stage-curtain crimson enamel and the gold of the trim. */
export const COLORS = {
	crimson: [0x7e, 0x0c, 0x1c],
	deep: [0x3a, 0x05, 0x0e],
	gold: [0xe2, 0xb0, 0x4a],
	lip: [0x5c, 0x0a, 0x17],
};

/** A stable 0..1 noise, so every render looks the same. */
function noise(seed) {
	const M = 4_294_967_296;
	let s = ((seed % M) + M) % M;
	return () => {
		s = (s * 1_664_525 + 1_013_904_223) % M;
		return s / M;
	};
}

function canvas2d(w, h) {
	const c = document.createElement("canvas");
	c.width = w;
	c.height = h;
	return [c, c.getContext("2d", { willReadFrequently: true })];
}

/** The outline as a canvas path, in a `w` x `w / 2` map. */
function outlinePath(points, w) {
	const k = w / (2 * TICKET.hw);
	const path = new Path2D();
	points.forEach((q, i) => {
		const x = (q.x + TICKET.hw) * k;
		const y = (TICKET.hh - q.y) * k;
		if (i === 0) {
			path.moveTo(x, y);
		} else {
			path.lineTo(x, y);
		}
	});
	path.closePath();
	return path;
}

/** One eighth note (or two beamed), head at the origin, `u` units tall. */
function note(ctx, u, beamed) {
	const head = (x, y) => {
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(-0.42);
		ctx.beginPath();
		ctx.ellipse(0, 0, u * 0.2, u * 0.14, 0, 0, Math.PI * 2);
		ctx.fill();
		ctx.restore();
	};
	const stem = u * 0.045;
	if (beamed) {
		const gap = u * 0.62;
		head(0, 0);
		head(gap, -u * 0.12);
		ctx.fillRect(u * 0.15, -u, stem, u * 0.98);
		ctx.fillRect(gap + u * 0.15, -u * 1.12, stem, u * 0.98);
		ctx.beginPath();
		ctx.moveTo(u * 0.15, -u);
		ctx.lineTo(gap + u * 0.15 + stem, -u * 1.12);
		ctx.lineTo(gap + u * 0.15 + stem, -u * 0.95);
		ctx.lineTo(u * 0.15, -u * 0.83);
		ctx.closePath();
		ctx.fill();
		return;
	}
	head(0, 0);
	ctx.fillRect(u * 0.15, -u, stem, u * 0.98);
	ctx.beginPath();
	ctx.moveTo(u * 0.15, -u);
	ctx.bezierCurveTo(
		u * 0.3,
		-u * 0.72,
		u * 0.62,
		-u * 0.62,
		u * 0.42,
		-u * 0.3
	);
	ctx.bezierCurveTo(
		u * 0.5,
		-u * 0.58,
		u * 0.32,
		-u * 0.68,
		u * 0.15,
		-u * 0.74
	);
	ctx.closePath();
	ctx.fill();
}

/** A five-point star of outer radius r at the origin. */
function star(ctx, r) {
	ctx.beginPath();
	for (let i = 0; i < 10; i += 1) {
		const a = -Math.PI / 2 + (i * Math.PI) / 5;
		const d = i % 2 ? r * 0.45 : r;
		ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
	}
	ctx.closePath();
	ctx.fill();
}

/** Everything gold on the face, in white on black, `w` x `w / 2`. */
function drawGold(ctx, points, w, font) {
	const k = w / (2 * TICKET.hw);
	const path = outlinePath(points, w);
	ctx.save();
	ctx.clip(path);
	// The trim line, following the edge 0.075 to 0.093 in.
	ctx.lineJoin = "round";
	ctx.strokeStyle = "#fff";
	ctx.lineWidth = 0.186 * k;
	ctx.stroke(path);
	ctx.strokeStyle = "#000";
	ctx.lineWidth = 0.15 * k;
	ctx.stroke(path);
	ctx.restore();
	ctx.fillStyle = "#fff";
	// ENCORE across the main part, ROUND END MUSIC under it.
	const mid = ((-TICKET.hw + TICKET.perf) / 2 + TICKET.hw) * k;
	ctx.textAlign = "center";
	ctx.textBaseline = "alphabetic";
	ctx.font = `${0.25 * k}px ${font}`;
	ctx.fillText("ENCORE", mid, (TICKET.hh + 0.07) * k, 1.08 * k);
	ctx.font = `${0.072 * k}px ${font}`;
	ctx.letterSpacing = `${0.018 * k}px`;
	ctx.fillText("ROUND END MUSIC", mid, (TICKET.hh + 0.23) * k, 1.0 * k);
	ctx.letterSpacing = "0px";
	// Music notes above the word.
	ctx.save();
	ctx.translate(mid - 0.42 * k, (TICKET.hh - 0.2) * k);
	ctx.rotate(-0.12);
	note(ctx, 0.17 * k, true);
	ctx.restore();
	ctx.save();
	ctx.translate(mid + 0.32 * k, (TICKET.hh - 0.21) * k);
	ctx.rotate(0.14);
	note(ctx, 0.15 * k, false);
	ctx.restore();
	// The stub: a star and ADMIT ONE up its length.
	const stub = ((TICKET.perf + TICKET.hw) / 2 + TICKET.hw - 0.04) * k;
	ctx.save();
	ctx.translate(stub, (TICKET.hh + 0.07) * k);
	ctx.rotate(-Math.PI / 2);
	ctx.font = `${0.072 * k}px ${font}`;
	ctx.letterSpacing = `${0.014 * k}px`;
	ctx.fillText("ADMIT ONE", 0, 0.026 * k, 0.5 * k);
	ctx.letterSpacing = "0px";
	ctx.restore();
	ctx.save();
	ctx.translate(stub, (TICKET.hh - 0.3) * k);
	star(ctx, 0.045 * k);
	ctx.restore();
}

/**
 * The face maps: colour, normal (from a height map), roughness/metalness
 * (G: roughness, B: metalness) and an emissive map so the gold glows a
 * little.
 */
export function faceMaps(points, w, font) {
	const h = w / 2;
	const k = w / (2 * TICKET.hw);
	const path = outlinePath(points, w);
	// Gold mask (sharp) and its height (soft shoulders).
	const [, g] = canvas2d(w, h);
	g.fillStyle = "#000";
	g.fillRect(0, 0, w, h);
	drawGold(g, points, w, font);
	const gold = g.getImageData(0, 0, w, h).data;
	const [, hm] = canvas2d(w, h);
	hm.fillStyle = "#000";
	hm.fillRect(0, 0, w, h);
	// The rim lip: a band along the edge, raised a little.
	hm.save();
	hm.clip(path);
	hm.filter = `blur(${w / 900}px)`;
	hm.strokeStyle = "#777";
	hm.lineWidth = 0.07 * k;
	hm.stroke(path);
	hm.restore();
	hm.filter = `blur(${w / 1400}px)`;
	hm.globalCompositeOperation = "lighten";
	drawGold(hm, points, w, font);
	hm.filter = "none";
	hm.globalCompositeOperation = "source-over";
	const height = hm.getImageData(0, 0, w, h).data;
	// The glow: gold blurred out over the enamel.
	const [glowCanvas, gl] = canvas2d(w, h);
	gl.fillStyle = "#000";
	gl.fillRect(0, 0, w, h);
	gl.filter = `blur(${w / 180}px)`;
	drawGold(gl, points, w, font);
	gl.filter = "none";
	gl.globalAlpha = 0.6;
	drawGold(gl, points, w, font);
	const glow = gl.getImageData(0, 0, w, h).data;

	const [normal, n] = canvas2d(w, h);
	const no = n.createImageData(w, h);
	const [rough, r] = canvas2d(w, h);
	const ro = r.createImageData(w, h);
	const [color, c] = canvas2d(w, h);
	const co = c.createImageData(w, h);
	const [emit, e] = canvas2d(w, h);
	const eo = e.createImageData(w, h);
	const at = (x, y) =>
		height[
			(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) *
				4
		] / 255;
	const strength = (w / 1024) * 5;
	const rand = noise(928);
	const perfX = (TICKET.perf + TICKET.hw) * k;
	const holeR = 0.014 * k;
	const holeGap = 0.06 * k;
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
			const m = gold[o] / 255;
			const lip = Math.min(1, (height[o] / 255) * 2) * (1 - m);
			// Curtain folds: soft vertical bands, darker towards the ends.
			const u = x / w;
			const v = y / h;
			const fold = 0.08 * Math.sin(u * 46) + 0.04 * Math.sin(u * 17 + 1.3);
			const vignette =
				1 - 0.55 * Math.abs(u - 0.4) ** 1.6 - 0.35 * Math.abs(v - 0.5) ** 2;
			const speck = (rand() - 0.5) * 0.04;
			// Perforation: a column of small dark holes.
			const py = ((y + holeGap / 2) % holeGap) - holeGap / 2;
			const hole = Math.hypot(x - perfX, py) < holeR ? 1 : 0;
			const shade = Math.max(0, vignette + fold + speck) * (1 - 0.75 * hole);
			for (let i = 0; i < 3; i += 1) {
				const enamel =
					COLORS.crimson[i] * shade * (1 - lip) + COLORS.lip[i] * lip * shade;
				const metal = COLORS.gold[i] * (0.92 + speck * 2);
				co.data[o + i] = Math.max(
					0,
					Math.min(255, metal * m + enamel * (1 - m))
				);
			}
			co.data[o + 3] = 255;
			ro.data[o] = 0;
			ro.data[o + 1] = (0.28 + 0.06 * m + 0.25 * hole) * 255;
			ro.data[o + 2] = m * 255;
			ro.data[o + 3] = 255;
			const gv = glow[o] / 255;
			eo.data[o] = 255 * gv;
			eo.data[o + 1] = 170 * gv;
			eo.data[o + 2] = 70 * gv;
			eo.data[o + 3] = 255;
		}
	}
	n.putImageData(no, 0, 0);
	r.putImageData(ro, 0, 0);
	c.putImageData(co, 0, 0);
	e.putImageData(eo, 0, 0);
	glowCanvas.remove();
	const normalMap = new CanvasTexture(normal);
	const roughnessMap = new CanvasTexture(rough);
	for (const t of [normalMap, roughnessMap]) {
		t.colorSpace = NoColorSpace;
		t.anisotropy = 8;
	}
	const map = new CanvasTexture(color);
	const emissiveMap = new CanvasTexture(emit);
	for (const t of [map, emissiveMap]) {
		t.colorSpace = SRGBColorSpace;
		t.anisotropy = 8;
	}
	return {
		emissiveMap,
		map,
		metalnessMap: roughnessMap,
		normalMap,
		roughnessMap,
	};
}
