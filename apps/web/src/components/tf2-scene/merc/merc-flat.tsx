"use client";

import { useEffect, useRef, useState } from "react";

import { edgeProfile, paintStrip } from "./flat-strip";
import { hasTrail, spriteUrl, type TrailLook, trailRgb } from "./trail";

function useProfile(type: TrailLook["type"]): Float32Array | null {
	const [profile, setProfile] = useState<Float32Array | null>(null);
	useEffect(() => {
		setProfile(null);
		if (!hasTrail(type)) {
			return;
		}
		let live = true;
		const image = new Image();
		image.decoding = "async";
		image.src = spriteUrl(type);
		image
			.decode()
			.then(() => {
				const canvas = document.createElement("canvas");
				canvas.width = image.naturalWidth;
				canvas.height = image.naturalHeight;
				const context = canvas.getContext("2d", { willReadFrequently: true });
				if (!(live && context)) {
					return;
				}
				context.drawImage(image, 0, 0);
				setProfile(
					edgeProfile(context.getImageData(0, 0, canvas.width, canvas.height))
				);
			})
			.catch(() => undefined);
		return () => {
			live = false;
		};
	}, [type]);
	return profile;
}

/** The trail as one flat strip, for browsers without the 3D scene. */
export function MercFlat({ look }: { look: TrailLook }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const profile = useProfile(look.type);
	const { color } = look;

	useEffect(() => {
		const element = canvas.current;
		const context = element?.getContext("2d");
		if (!(element && context && profile)) {
			return;
		}
		const paint = () => {
			const scale = Math.min(window.devicePixelRatio || 1, 2);
			const width = Math.max(1, Math.round(element.clientWidth * scale));
			const height = Math.max(1, Math.round(element.clientHeight * scale));
			element.width = width;
			element.height = height;
			const pixels = context.createImageData(width, height);
			paintStrip(pixels, profile, trailRgb(color));
			context.putImageData(pixels, 0, 0);
		};
		paint();
		const observer = new ResizeObserver(paint);
		observer.observe(element);
		return () => observer.disconnect();
	}, [color, profile]);

	if (!hasTrail(look.type)) {
		return (
			<p className="absolute inset-0 flex items-center justify-center text-muted-foreground text-sm">
				No trail
			</p>
		);
	}
	return <canvas className="absolute inset-0 size-full" ref={canvas} />;
}
