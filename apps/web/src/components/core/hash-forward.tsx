"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Keeps old links working after a row or card moved to another page: when
 * the address's anchor is one of `moved`'s keys, the page is replaced by the
 * new address. Pass a module constant, not a fresh object.
 */
export function HashForward({
	moved,
}: {
	moved: Readonly<Record<string, string>>;
}) {
	const router = useRouter();
	useEffect(() => {
		const to = moved[decodeURIComponent(window.location.hash.slice(1))];
		if (to) {
			router.replace(to as Route);
		}
	}, [moved, router]);
	return null;
}
