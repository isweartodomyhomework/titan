"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";

import { SETTINGS_QUERY_KEY } from "@/components/core/use-settings";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";
import { ME_QUERY_KEY } from "@/lib/live/query-keys";
import { deviceZone, isTimeZone, setViewerZone } from "@/lib/zone";

/**
 * Keeps the site's clock on the account's time zone (#960): every formatter
 * in lib/zone.ts reads it. Signed out, it follows the browser. A signed-in
 * account with no zone yet gets the browser's saved once, so the launcher,
 * the game servers and the bot use it too; it can be changed in Settings.
 */
export function ViewerZoneSync() {
	const { data: me } = useMe();
	const queryClient = useQueryClient();
	const tried = useRef(false);
	// `undefined` is a viewer that has not loaded: keep the saved zone.
	const known = me !== undefined;
	const signedIn = Boolean(me);
	const zone = me?.timezone ?? null;

	useEffect(() => {
		if (known) {
			setViewerZone(zone);
		}
	}, [known, zone]);

	useEffect(() => {
		if (!signedIn || zone || tried.current) {
			return;
		}
		const detected = deviceZone();
		if (!isTimeZone(detected)) {
			return;
		}
		tried.current = true;
		api
			.patch<{ ok: true }>("/api/core/settings/general", {
				timezone: detected,
			})
			.then(() =>
				Promise.all([
					queryClient.invalidateQueries({ queryKey: ME_QUERY_KEY }),
					queryClient.invalidateQueries({ queryKey: SETTINGS_QUERY_KEY }),
				])
			)
			// A zone the API does not know stays unsaved; the site still
			// shows the browser's, and the next visit tries again.
			.catch(() => undefined);
	}, [signedIn, zone, queryClient]);

	return null;
}
