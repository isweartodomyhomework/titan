// The update page's latest notes (components/legends/legends-feed.ts), read
// once per request on the server through the site's public read of the
// Updates hub, cached like the hub itself.
import type { UpdateCard } from "@hype/contracts/updates";
import { cache } from "react";

import { legendsFeedFrom } from "@/components/legends/legends-feed";

import { apiGetPublic } from "./api";

/** The hub's newest entries of the update's season, newest first. */
export const getLegendsFeed = cache(
	(): Promise<UpdateCard[]> =>
		legendsFeedFrom((path) => apiGetPublic<unknown>(path))
);
