"use client";

import { type ReactNode, type RefObject, useEffect, useState } from "react";
import { createPortal } from "react-dom";

import { PlayerLink } from "./profile-hover";

/** The player of a mention link: `/u/<id>`, or the forum's `/profiles/<id>`. */
const PROFILE_RE = /^\/(?:u|profiles)\/(7656\d{13})$/u;

interface MentionSlot {
	key: number;
	slot: HTMLElement;
	steamId: string;
	text: string;
}

/**
 * The @mentions in server HTML (`a.mention`, #770) as the site's player
 * links: pointing at one shows the player's card, as their name does
 * anywhere else. Each link gives its place to a slot the player link is
 * drawn in, linking to `/u/<id>`. Render what this returns next to the HTML.
 */
export function useMentionCards(
	ref: RefObject<HTMLElement | null>,
	html: string
): ReactNode {
	const [slots, setSlots] = useState<MentionSlot[]>([]);
	useEffect(() => {
		const root = ref.current;
		const found: MentionSlot[] = [];
		if (root && html.includes("mention")) {
			for (const link of root.querySelectorAll<HTMLElement>("a.mention")) {
				const href = link.getAttribute("href") ?? "";
				const steamId = PROFILE_RE.exec(href)?.[1];
				if (steamId) {
					const slot = document.createElement("span");
					link.replaceWith(slot);
					const text = link.textContent ?? "";
					found.push({ key: found.length, slot, steamId, text });
				}
			}
		}
		setSlots(found);
	}, [ref, html]);
	return slots.map((mention) =>
		createPortal(
			<PlayerLink className="mention" steamId={mention.steamId}>
				{mention.text}
			</PlayerLink>,
			mention.slot,
			String(mention.key)
		)
	);
}
