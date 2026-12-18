"use client";

// Post insights (#790), the reader's side: a post card that stays on screen
// counts as a view of it, opening its author's profile from it counts as a
// profile visit, and a follow made from its author's hover card counts as a
// follow from the post. The server counts each reader once per post and day.
import { POST_VIEWS_MAX } from "@hype/contracts/social-insights";
import { useEffect } from "react";
import { api } from "@/lib/api-client";

/** How long a card must stay on screen to count. */
const DWELL_MS = 1000;
/** Views are sent in batches, at most this often. */
const FLUSH_MS = 4000;
/** A follow counts from the post whose author link was used this recently. */
const FOLLOW_WINDOW_MS = 10 * 60_000;

const POST_ID = /^post-([a-f0-9]{24})$/u;
const PROFILE = /^\/u\/([^/?#]+)/u;

/** The post a card belongs to, from its `post-<id>` id. */
const postIdOf = (el: Element | null) =>
	el ? (POST_ID.exec(el.id)?.[1] ?? null) : null;

const cardOf = (el: Element | null) =>
	el?.closest<HTMLElement>("article[id^='post-']") ?? null;

/**
 * The author's link of a card: its first profile link (the avatar). Links
 * to other players (mentions) don't count for the post.
 */
function authorLink(link: HTMLAnchorElement, card: HTMLElement) {
	const first = card.querySelector<HTMLAnchorElement>("a[href^='/u/']");
	return first !== null && first.pathname === link.pathname;
}

let lastAuthorLink: { at: number; postId: string; steamId: string } | null =
	null;

/** `viaPostId` for a follow of `steamId`, when it came from a post. */
export function followVia(steamId: string): { viaPostId?: string } {
	const last = lastAuthorLink;
	if (last?.steamId === steamId && Date.now() - last.at < FOLLOW_WINDOW_MS) {
		return { viaPostId: last.postId };
	}
	return {};
}

function send(path: string, body?: unknown) {
	// keepalive: a view seen just before leaving the page still arrives.
	api.post(path, body, { idempotencyKey: false, keepalive: true }).catch(() => {
		// Counting is best effort.
	});
}

/** The author's profile link of a post card, from a click or hover in it. */
function authorTarget(target: EventTarget | null) {
	const link =
		target instanceof Element
			? target.closest<HTMLAnchorElement>("a[href^='/u/']")
			: null;
	const card = cardOf(link);
	const postId = postIdOf(card);
	if (!(link && card && postId && authorLink(link, card))) {
		return null;
	}
	const steamId = PROFILE.exec(link.pathname)?.[1];
	return steamId ? { postId, steamId } : null;
}

function watchCards() {
	const queued = new Set<string>();
	const sent = new Set<string>();
	const timers = new Map<Element, number>();
	let flushTimer = 0;

	const flush = () => {
		window.clearTimeout(flushTimer);
		flushTimer = 0;
		const ids = [...queued].slice(0, POST_VIEWS_MAX);
		for (const id of ids) {
			queued.delete(id);
			sent.add(id);
		}
		if (ids.length > 0) {
			send("/api/social/posts/views", { ids });
		}
		if (queued.size > 0) {
			flush();
		}
	};
	const queue = (id: string) => {
		if (sent.has(id)) {
			return;
		}
		queued.add(id);
		if (queued.size >= POST_VIEWS_MAX) {
			flush();
		} else if (!flushTimer) {
			flushTimer = window.setTimeout(flush, FLUSH_MS);
		}
	};

	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				const id = postIdOf(entry.target);
				const viewport = entry.rootBounds?.height ?? window.innerHeight;
				// Half the card, or half the screen for a tall one.
				const seen =
					entry.intersectionRatio >= 0.5 ||
					entry.intersectionRect.height >= viewport / 2;
				const timer = timers.get(entry.target);
				if (seen && id && timer === undefined) {
					timers.set(
						entry.target,
						window.setTimeout(() => queue(id), DWELL_MS)
					);
				} else if (!seen && timer !== undefined) {
					window.clearTimeout(timer);
					timers.delete(entry.target);
				}
			}
		},
		{ threshold: [0, 0.25, 0.5, 0.75, 1] }
	);
	const observed = new WeakSet<Element>();
	const scan = () => {
		for (const card of document.querySelectorAll("article[id^='post-']")) {
			if (!observed.has(card) && postIdOf(card)) {
				observed.add(card);
				observer.observe(card);
			}
		}
	};
	let scanFrame = 0;
	const mutations = new MutationObserver(() => {
		if (!scanFrame) {
			scanFrame = window.requestAnimationFrame(() => {
				scanFrame = 0;
				scan();
			});
		}
	});
	scan();
	mutations.observe(document.body, { childList: true, subtree: true });

	const onClick = (event: MouseEvent) => {
		const hit = authorTarget(event.target);
		if (hit) {
			lastAuthorLink = { at: Date.now(), ...hit };
			send(`/api/social/posts/${hit.postId}/profile-visit`);
		}
	};
	const onPointerOver = (event: PointerEvent) => {
		const hit = authorTarget(event.target);
		if (hit) {
			lastAuthorLink = { at: Date.now(), ...hit };
		}
	};
	const onHide = () => flush();
	document.addEventListener("click", onClick, true);
	document.addEventListener("pointerover", onPointerOver, true);
	window.addEventListener("pagehide", onHide);
	return () => {
		flush();
		observer.disconnect();
		mutations.disconnect();
		window.cancelAnimationFrame(scanFrame);
		for (const timer of timers.values()) {
			window.clearTimeout(timer);
		}
		document.removeEventListener("click", onClick, true);
		document.removeEventListener("pointerover", onPointerOver, true);
		window.removeEventListener("pagehide", onHide);
	};
}

/** Mounted once for the whole site (providers.tsx). */
export function PostViewTracker() {
	useEffect(() => {
		if (typeof IntersectionObserver === "undefined") {
			return;
		}
		return watchCards();
	}, []);
	return null;
}
