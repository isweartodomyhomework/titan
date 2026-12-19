import { describe, expect, test } from "bun:test";

import { drawerLinkHref } from "./side-panel-link";

const here = { origin: "https://titan.tf", pathname: "/", search: "" };
const tap = { button: 0, modified: false };
const link = (
	href: string,
	extra: { download?: boolean; target?: string } = {}
) => ({
	download: extra.download ?? false,
	href,
	target: extra.target ?? "",
});

describe("drawerLinkHref", () => {
	test("a page of the site goes through the router", () => {
		expect(drawerLinkHref(link("https://titan.tf/stats"), here, tap)).toBe(
			"/stats"
		);
		expect(drawerLinkHref(link("/events/12?x=1#rsvp"), here, tap)).toBe(
			"/events/12?x=1#rsvp"
		);
		expect(drawerLinkHref(link("/?tab=friends"), here, tap)).toBe(
			"/?tab=friends"
		);
	});

	test("the browser keeps new tabs, downloads and modified clicks", () => {
		expect(
			drawerLinkHref(link("/stats", { target: "_blank" }), here, tap)
		).toBeNull();
		expect(drawerLinkHref(link("/stats", { target: "_self" }), here, tap)).toBe(
			"/stats"
		);
		expect(
			drawerLinkHref(link("/stats", { download: true }), here, tap)
		).toBeNull();
		expect(
			drawerLinkHref(link("/stats"), here, { button: 0, modified: true })
		).toBeNull();
		expect(
			drawerLinkHref(link("/stats"), here, { button: 1, modified: false })
		).toBeNull();
	});

	test("other sites, other schemes and the API are left alone", () => {
		expect(
			drawerLinkHref(link("https://docs.titan.tf/"), here, tap)
		).toBeNull();
		expect(
			drawerLinkHref(link("steam://connect/1.2.3.4:27015"), here, tap)
		).toBeNull();
		expect(
			drawerLinkHref(link("/api/social/rss/activity"), here, tap)
		).toBeNull();
	});

	test("a jump within this page is left to the browser", () => {
		expect(drawerLinkHref(link("/#feed"), here, tap)).toBeNull();
		expect(
			drawerLinkHref(
				link("/activity#feed"),
				{ ...here, pathname: "/activity" },
				tap
			)
		).toBeNull();
	});
});
