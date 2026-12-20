"use client";

import { useSyncExternalStore } from "react";

import { deviceZone, subscribeViewerZone, viewerZone } from "@/lib/zone";

/**
 * The zone every time on the site shows in (#960), for components that must
 * draw again when the account's zone changes. The server and the hydration
 * pass see the server's zone, so the markup matches; the browser's answer
 * follows right after.
 */
export function useViewerZone(): string {
	return useSyncExternalStore(subscribeViewerZone, viewerZone, deviceZone);
}
