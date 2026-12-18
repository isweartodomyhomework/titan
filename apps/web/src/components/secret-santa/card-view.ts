// The home card's words for each state of Secret Santa. Plain TypeScript
// (no React), so the states are tested without rendering.

import { fullNumber } from "@hype/contracts/number-format";
import type { SantaState } from "@hype/contracts/secret-santa";
import type { Route } from "next";

import { countdownText, countdownTo, utcStamp } from "./format";

export const SANTA_HREF = "/secret-santa" as Route;

/** What the card says and the one thing it offers. */
export interface SantaCardView {
	/** "signin": the Steam sign-in button, back to the event page. */
	action: { href: Route; label: string } | "signin";
	line: string;
	/** Draw the parcel tied up (the viewer has a gift in or one waiting). */
	sealed: boolean;
}

const players = (n: number) =>
	`${fullNumber(n)} ${n === 1 ? "player has" : "players have"}`;

/**
 * The card's text for the viewer, or null when there is nothing to show (no
 * event, or it is not running: not open yet, over or cancelled).
 */
export function santaCardView(state: SantaState): SantaCardView | null {
	const { event, viewer } = state;
	if (!(event && ["join", "waiting", "open"].includes(event.stage))) {
		return null;
	}
	const opens = utcStamp(event.schedule.opensAt);
	const see = { href: SANTA_HREF, label: "See Secret Santa" };
	if (!viewer) {
		return event.stage === "join"
			? {
					action: "signin",
					line: `${players(event.joinedCount)} joined. Put in a gift from your inventory and open one on ${opens}.`,
					sealed: false,
				}
			: {
					action: see,
					line:
						event.stage === "open"
							? "Gifts are being opened."
							: `Gifts open on ${opens}.`,
					sealed: true,
				};
	}
	const { incoming, outgoing: out } = viewer;
	if (incoming?.canOpen) {
		return {
			action: { href: SANTA_HREF, label: "Open your gift" },
			line: "Your gift is here.",
			sealed: true,
		};
	}
	if (incoming?.state === "opened") {
		return {
			action: { href: SANTA_HREF, label: "See what you got" },
			line: "You opened your gift.",
			sealed: false,
		};
	}
	if (out && out.state !== "returned") {
		const matched = viewer.entry?.state === "matched";
		return {
			action: { href: SANTA_HREF, label: "See your gift" },
			line: matched
				? `You are matched. Gifts open on ${opens}.`
				: "Your gift is in. Waiting for a match.",
			sealed: true,
		};
	}
	if (out?.returnedReason === "solo") {
		return {
			action: see,
			line: "Your gift came back: nobody was left to match with.",
			sealed: false,
		};
	}
	if (event.stage === "join") {
		return {
			action: { href: SANTA_HREF, label: "Join and put in a gift" },
			line: `${players(event.joinedCount)} joined. Put in a gift from your inventory and open one on ${opens}.`,
			sealed: false,
		};
	}
	return {
		action: see,
		line: `Joining is closed. ${players(event.joinedCount)} joined this year.`,
		sealed: false,
	};
}

/** "Joining closes in 6 d 3 h", "Gifts open in 4 h 12 min", "Gifts are open". */
export function santaCardWhen(state: SantaState, now: number): string {
	const { event } = state;
	if (!event) {
		return "";
	}
	if (event.stage === "join") {
		return `Joining closes in ${countdownText(countdownTo(event.schedule.signupClosesAt, now))}`;
	}
	if (event.stage === "waiting") {
		return `Gifts open in ${countdownText(countdownTo(event.schedule.opensAt, now))}`;
	}
	return "Gifts are open";
}
