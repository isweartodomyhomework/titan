"use client";

/**
 * Farm3D: the farm's land, bed, crop and yard as TF2's own 3D models,
 * standing in Harvest (farm-3d-world.ts). It lays a canvas under the play
 * area and fits the 3D bed onto the page's plot box, so everything the page
 * still draws over the plot stays in place. Until the world is up, or where
 * WebGL or a model is missing, the flat farm art shows as before; once it is
 * up `onReady(true)` lets the scene hide the flat art.
 */

import { hasWebGL } from "@hype/tf-stage";
import { useEffect, useRef, useState } from "react";
import type { FarmTheme, FarmWorld } from "./farm-3d-world";
import type { FarmStage } from "./farm-art-crops";
import type { CropFx } from "./farm-scene-hooks";

const SOIL = "/arcade/farm/tf2/soil.webp";

/** How much wider than the crate the plot box is drawn (planter.webp). */
const BED_IN_PLOT = 0.94;

export function Farm3D({
	crop,
	stage,
	theme,
	ready,
	fx,
	pours,
	wet,
	onReady,
}: {
	crop: string | null;
	stage: FarmStage;
	theme: FarmTheme;
	ready: boolean;
	fx: CropFx;
	pours: number;
	wet: number;
	onReady: (up: boolean) => void;
}) {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const [world, setWorld] = useState<FarmWorld | null>(null);
	const first = useRef({ crop, stage, theme });
	first.current = world ? first.current : { crop, stage, theme };
	const report = useRef(onReady);
	report.current = onReady;

	// The world, once: three.js loads on demand, so the page shows first.
	useEffect(() => {
		const canvas = canvasRef.current;
		if (!(canvas && hasWebGL())) {
			return;
		}
		let gone = false;
		let made: FarmWorld | null = null;
		const still =
			window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
			canvas.closest("[data-quiet]") !== null;
		import("./farm-3d-world")
			.then(({ createFarmWorld }) =>
				createFarmWorld(canvas, {
					reducedMotion: still,
					soil: SOIL,
					theme: first.current.theme,
				})
			)
			.then(async (next) => {
				made = next;
				if (gone) {
					next.dispose();
					return;
				}
				await next.setCrop(first.current.crop, first.current.stage);
				if (!gone) {
					setWorld(next);
				}
			})
			.catch((error: unknown) => {
				console.warn("Titan Farm stays flat:", error);
			});
		return () => {
			gone = true;
			made?.dispose();
			report.current(false);
		};
	}, []);

	// Fit the bed onto the plot box whenever the page moves it.
	useEffect(() => {
		const canvas = canvasRef.current;
		const scene = canvas?.closest("section");
		const plot = scene?.querySelector(".tf-plot");
		if (!(world && canvas && scene && plot)) {
			return;
		}
		const fit = () => {
			const room = scene.getBoundingClientRect();
			const box = plot.getBoundingClientRect();
			const width = box.width * BED_IN_PLOT;
			world.frame(
				{
					height: box.height,
					width,
					x: box.left - room.left + (box.width - width) / 2,
					y: box.top - room.top,
				},
				room.width,
				room.height
			);
		};
		fit();
		const watch = new ResizeObserver(fit);
		watch.observe(scene);
		watch.observe(plot);
		report.current(true);
		return () => watch.disconnect();
	}, [world]);

	// Draw only while it can be seen.
	useEffect(() => {
		const canvas = canvasRef.current;
		if (!(world && canvas)) {
			return;
		}
		let seen = true;
		const update = () => world.run(seen && !document.hidden);
		const watch = new IntersectionObserver(([entry]) => {
			seen = entry?.isIntersecting ?? true;
			update();
		});
		watch.observe(canvas);
		document.addEventListener("visibilitychange", update);
		update();
		return () => {
			watch.disconnect();
			document.removeEventListener("visibilitychange", update);
			world.run(false);
		};
	}, [world]);

	useEffect(() => {
		world?.setCrop(crop, stage).catch(() => report.current(false));
	}, [world, crop, stage]);

	useEffect(() => {
		world?.setTheme(theme).catch(() => report.current(false));
	}, [world, theme]);

	useEffect(() => {
		world?.setReady(ready);
	}, [world, ready]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: fx.runs counts the moments, so each new one plays even when its kind repeats.
	useEffect(() => {
		if (world && fx.kind) {
			world.play(fx.kind);
		}
	}, [world, fx.kind, fx.runs]);

	useEffect(() => {
		if (world && pours > 0) {
			world.play("pour");
		}
	}, [world, pours]);

	useEffect(() => {
		if (world && wet > 0) {
			world.play("wet");
		}
	}, [world, wet]);

	return (
		<canvas
			className="tf-3d"
			data-up={world ? "" : undefined}
			ref={canvasRef}
		/>
	);
}
