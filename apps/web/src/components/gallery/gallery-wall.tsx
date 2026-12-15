"use client";

import { type ComponentProps, useCallback, useEffect, useState } from "react";

import { api } from "@/lib/api-client";

import { GalleryPage } from "./gallery-page";
import { readWall } from "./read-wall";
import type { GallerySet } from "./types";

/**
 * A picture wall that arrives in two steps: the server draws the first
 * tiles (`set.images`), then the browser reads the rest, so the order, the
 * years and the viewer cover the whole wall.
 */
export function GalleryWall({
	set,
	...page
}: Omit<ComponentProps<typeof GalleryPage>, "loading" | "onLoadMore">) {
	const [full, setFull] = useState<GallerySet | null>(null);
	const partial = set.images.length < set.total;
	const [loading, setLoading] = useState(partial);
	const [attempt, setAttempt] = useState(0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` reads again after a failure
	useEffect(() => {
		if (!partial) {
			return;
		}
		const stop = new AbortController();
		setLoading(true);
		readWall(set.id, (path, query) =>
			api.get(path, query, { signal: stop.signal })
		)
			.then((wall) => {
				setFull(wall);
				setLoading(false);
			})
			.catch(() => {
				// The first tiles stay; "Load more" tries again.
				if (!stop.signal.aborted) {
					setLoading(false);
				}
			});
		return () => stop.abort();
	}, [partial, set.id, attempt]);

	const again = useCallback(() => setAttempt((count) => count + 1), []);
	return (
		<GalleryPage
			{...page}
			loading={loading}
			onLoadMore={again}
			set={full ?? set}
		/>
	);
}
