// The Encore Ticket (titan#928), built in code like the Juggernaut Disc
// (juggernaut-disc-scene.js): no model files and no image model.
//
// A thick enamel ticket in the shape of the other ticket consumables (Entry
// Ticket, Escape Ticket): notched corners, scalloped ends, a raised rim and a
// gold inner line, bent a little as if it had been in a pocket. Lit like the
// other item pictures, with a soft glow behind it.
//
//   face   deep stage-curtain crimson, faint curtain folds, a raised gold
//          trim line following the edge, ENCORE in raised gold that glows a
//          little, two music notes and ROUND END MUSIC under it
//   stub   past a row of perforation holes, ADMIT ONE up the stub and a star
//
// The face maps are in encore-ticket-face.js. render-encore-ticket.ts draws
// it in headless Chromium into public/art/items/encore-ticket.webp.
import {
	ACESFilmicToneMapping,
	BufferGeometry,
	DirectionalLight,
	Float32BufferAttribute,
	Group,
	Mesh,
	MeshPhysicalMaterial,
	PerspectiveCamera,
	PMREMGenerator,
	Scene,
	Shape,
	ShapeGeometry,
	SRGBColorSpace,
	Vector2,
	WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { TessellateModifier } from "three/addons/modifiers/TessellateModifier.js";
import {
	mergeVertices,
	toCreasedNormals,
} from "three/addons/utils/BufferGeometryUtils.js";
import { faceMaps, TICKET } from "./encore-ticket-face.js";

/** Points of an arc around (cx, cy), from angle a0 to a1. */
function arc(out, cx, cy, r, a0, a1, steps) {
	for (let i = 0; i <= steps; i += 1) {
		const a = a0 + ((a1 - a0) * i) / steps;
		out.push(new Vector2(cx + r * Math.cos(a), cy + r * Math.sin(a)));
	}
}

/** Notch centres along a short end, between the corner bites. */
function notchCentres() {
	const { bite, hh, notches } = TICKET;
	const span = 2 * (hh - bite);
	return Array.from(
		{ length: notches },
		(_, i) => -hh + bite + (span * (i + 1)) / (notches + 1)
	);
}

/** The ticket outline, counter-clockwise, as a closed list of points. */
export function outline() {
	const { bite, hh, hw, notch } = TICKET;
	const p = [];
	const ys = notchCentres();
	// Bottom edge, then the bottom right bite.
	p.push(new Vector2(-hw + bite, -hh));
	arc(p, hw, -hh, bite, Math.PI, Math.PI / 2, 24);
	// Right end, going up, with its notches.
	for (const y of ys) {
		arc(p, hw, y, notch, -Math.PI / 2, (-3 * Math.PI) / 2, 20);
	}
	arc(p, hw, hh, bite, -Math.PI / 2, -Math.PI, 24);
	// Top edge, then the top left bite.
	arc(p, -hw, hh, bite, 0, -Math.PI / 2, 24);
	// Left end, going down.
	for (const y of [...ys].reverse()) {
		arc(p, -hw, y, notch, Math.PI / 2, -Math.PI / 2, 20);
	}
	arc(p, -hw, -hh, bite, Math.PI / 2, 0, 24);
	// Drop repeated points where arcs meet, and split the long straight edges
	// so the edge wall bends with the faces.
	const kept = p.filter((q, i) => i === 0 || q.distanceTo(p[i - 1]) > 1e-6);
	const out = [];
	kept.forEach((q, i) => {
		const next = kept[(i + 1) % kept.length];
		const steps = Math.max(1, Math.ceil(q.distanceTo(next) / 0.02));
		for (let s = 0; s < steps; s += 1) {
			out.push(q.clone().lerp(next, s / steps));
		}
	});
	return out;
}

/** The ends curl back around a cylinder of radius TICKET.bend. */
function bend(geo) {
	const pos = geo.getAttribute("position");
	const R = TICKET.bend;
	for (let i = 0; i < pos.count; i += 1) {
		const x = pos.getX(i);
		const z = pos.getZ(i);
		const t = x / R;
		pos.setXYZ(
			i,
			(R + z) * Math.sin(t),
			pos.getY(i),
			(R + z) * Math.cos(t) - R
		);
	}
	pos.needsUpdate = true;
}

/** A flat face of the ticket at height z, finely split so it can bend. */
function capGeometry(points, z, facing) {
	let geo = new ShapeGeometry(new Shape(points));
	geo.deleteAttribute("normal");
	geo.deleteAttribute("uv");
	geo = new TessellateModifier(0.035, 14).modify(geo);
	geo = mergeVertices(geo, 1e-6);
	const pos = geo.getAttribute("position");
	const uv = new Float32Array(pos.count * 2);
	for (let i = 0; i < pos.count; i += 1) {
		uv[i * 2] = (pos.getX(i) + TICKET.hw) / (2 * TICKET.hw);
		uv[i * 2 + 1] = (pos.getY(i) + TICKET.hh) / (2 * TICKET.hh);
		pos.setZ(i, z);
	}
	geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
	if (facing < 0) {
		// Turn the back face over so it faces -Z.
		const index = geo.getIndex();
		for (let i = 0; i < index.count; i += 3) {
			const a = index.getX(i + 1);
			index.setX(i + 1, index.getX(i + 2));
			index.setX(i + 2, a);
		}
	}
	bend(geo);
	geo.computeVertexNormals();
	return geo;
}

/** The straight edge wall between the two faces. */
function wallGeometry(points) {
	const n = points.length;
	const h = TICKET.half;
	const positions = [];
	for (const q of points) {
		positions.push(q.x, q.y, -h, q.x, q.y, h);
	}
	const index = [];
	for (let i = 0; i < n; i += 1) {
		const a = i * 2;
		const b = ((i + 1) % n) * 2;
		index.push(a, b, b + 1, a, b + 1, a + 1);
	}
	const geo = new BufferGeometry();
	geo.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geo.setIndex(index);
	bend(geo);
	return toCreasedNormals(geo, 0.7);
}

/** The ticket as a group facing +Z. */
export function buildTicket(font, mapSize = 2048) {
	const points = outline();
	const face = new MeshPhysicalMaterial({
		...faceMaps(points, mapSize, font),
		clearcoat: 0.7,
		clearcoatRoughness: 0.25,
		color: 0xff_ff_ff,
		emissive: 0xff_ff_ff,
		emissiveIntensity: 0.7,
		metalness: 1,
		normalScale: new Vector2(1, 1),
		roughness: 1,
	});
	const enamel = new MeshPhysicalMaterial({
		clearcoat: 0.6,
		clearcoatRoughness: 0.3,
		color: 0x5c_0a_17,
		metalness: 0.1,
		roughness: 0.4,
	});
	// The cut edge: the same enamel, but matte, so it does not catch the
	// light as a pale strip.
	const edge = new MeshPhysicalMaterial({
		color: 0x4a_07_12,
		envMapIntensity: 0.35,
		metalness: 0.05,
		roughness: 0.6,
	});
	const ticket = new Group();
	ticket.add(
		new Mesh(capGeometry(points, TICKET.half, 1), face),
		new Mesh(capGeometry(points, -TICKET.half, -1), enamel),
		new Mesh(wallGeometry(points), edge)
	);
	return ticket;
}

/** Rest pose: lying back, rising to the right, like the other tickets. */
export const POSE = { tilt: -0.62, yaw: -0.18, roll: 0.36 };

/** Draws the ticket into a `px` square canvas (supersampled 4x). */
export function renderTicket(px, font, pose = POSE) {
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
	const ticket = buildTicket(font);
	ticket.rotation.set(pose.tilt, pose.yaw, pose.roll, "XYZ");
	scene.add(ticket);
	renderer.render(scene, camera);
	// A soft warm glow behind the ticket, like the other ticket pictures.
	const out = document.createElement("canvas");
	out.width = big;
	out.height = big;
	const ctx = out.getContext("2d");
	const halo = ctx.createRadialGradient(
		big / 2,
		big / 2,
		0,
		big / 2,
		big / 2,
		big * 0.5
	);
	halo.addColorStop(0, "rgba(255, 186, 96, 0.34)");
	halo.addColorStop(0.5, "rgba(255, 150, 80, 0.12)");
	halo.addColorStop(0.85, "rgba(255, 130, 80, 0)");
	ctx.fillStyle = halo;
	ctx.fillRect(0, 0, big, big);
	ctx.drawImage(canvas, 0, 0);
	let src = out;
	let size = big;
	while (size > px) {
		const next = Math.max(px, size / 2);
		const dst = document.createElement("canvas");
		dst.width = next;
		dst.height = next;
		const c = dst.getContext("2d");
		c.imageSmoothingQuality = "high";
		c.drawImage(src, 0, 0, next, next);
		src = dst;
		size = next;
	}
	renderer.dispose();
	renderer.forceContextLoss();
	return src;
}
