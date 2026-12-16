import type { ComponentProps } from "react";

type PictureProps = Omit<ComponentProps<"img">, "height" | "src" | "width"> & {
	alt: string;
	size?: [width: number, height: number];
	src: string;
};

/** A bundled picture. `size` is its shape until the CSS sizes it. */
export function Picture({ alt, size = [1280, 720], ...rest }: PictureProps) {
	const [width, height] = size;
	return (
		// biome-ignore lint/performance/noImgElement: a Vite app, no next/image; bundled art only
		<img alt={alt} draggable={false} height={height} width={width} {...rest} />
	);
}
