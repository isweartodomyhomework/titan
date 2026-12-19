/// <reference types="bun" />
// Pure helpers of the community fight block: time left, order and vote
// shares, the vote after the viewer's pick, and the news bot's lines.
import { describe, expect, test } from "bun:test";
import type { LegendOrder, LegendVote } from "@hype/contracts/legends-hunt";

import {
	LEGENDS_NEWS_MAX,
	legendsNewsFrom,
	orderPercent,
	ordersFilledText,
	timeLeftText,
	validTime,
	votedOptions,
	voteShare,
} from "./legends-fight-text";

const MIN = 60_000;
const HOUR = 60 * MIN;

type Option = LegendVote["options"][number];
const BOUNTY: Option = { id: "bounty", label: "Bounty", text: "", votes: 3 };
const RALLY: Option = { id: "rally", label: "Rally", text: "", votes: 1 };
const OPTIONS = [BOUNTY, RALLY];

const order = (patch: Partial<LegendOrder>): LegendOrder => ({
	code: "kill",
	endsAt: "2026-12-20T12:00:00.000Z",
	goal: 100,
	label: "Get 100 kills",
	progress: 0,
	status: "open",
	...patch,
});

const BOT = {
	id: "bot1",
	name: "Return of the Legends",
	picture: null,
	slug: "return-of-the-legends",
};

const post = (id: string, title: string, publishedAt: string) => ({
	id,
	news: {
		bot: BOT,
		excerpt: `${title} text`,
		link: "https://titan.tf/",
		picture: null,
		publishedAt,
		title,
	},
});

const profile = (latest: unknown[]) => ({
	about: "",
	bot: BOT,
	canManage: false,
	dailyCap: 50,
	firstPostAt: null,
	latest,
	muted: false,
	postCount: latest.length,
	siteUrl: "https://titan.tf",
	status: "active",
});

describe("time left", () => {
	test("days, hours and minutes, null once past", () => {
		expect(timeLeftText(2 * 24 * HOUR + 4 * HOUR, 0)).toBe("2 days 4 h");
		expect(timeLeftText(24 * HOUR, 0)).toBe("1 day");
		expect(timeLeftText(5 * HOUR + 12 * MIN, 0)).toBe("5 h 12 min");
		expect(timeLeftText(3 * HOUR, 0)).toBe("3 h");
		expect(timeLeftText(14 * MIN + 5000, 0)).toBe("14 min");
		expect(timeLeftText(30_000, 0)).toBe("under a minute");
		expect(timeLeftText(0, 0)).toBeNull();
		expect(timeLeftText(Number.NaN, 0)).toBeNull();
	});

	test("a wake time is real only when it parses", () => {
		expect(validTime("2026-12-20T12:00:00.000Z")).toBe(true);
		expect(validTime("")).toBe(false);
		expect(validTime("soon")).toBe(false);
	});
});

describe("orders", () => {
	test("percent is whole and stops at 0 and 100", () => {
		expect(orderPercent({ goal: 100, progress: 38 })).toBe(38);
		expect(orderPercent({ goal: 400, progress: 480 })).toBe(100);
		expect(orderPercent({ goal: 3, progress: 2 })).toBe(66);
		expect(orderPercent({ goal: 0, progress: 5 })).toBe(0);
		expect(orderPercent({ goal: 10, progress: -1 })).toBe(0);
	});

	test("how many are filled", () => {
		const orders = [order({ status: "filled" }), order({}), order({})];
		expect(ordersFilledText(orders)).toBe("1 of 3 filled");
	});
});

describe("vote", () => {
	test("each option's share, 0 with no votes", () => {
		expect(voteShare(BOUNTY, OPTIONS)).toBe(75);
		expect(voteShare(RALLY, OPTIONS)).toBe(25);
		const none = OPTIONS.map((o) => ({ ...o, votes: 0 }));
		expect(voteShare({ ...BOUNTY, votes: 0 }, none)).toBe(0);
	});

	test("a first vote adds one; a change moves one", () => {
		const first = votedOptions(OPTIONS, null, "rally");
		expect(first.map((o) => o.votes)).toEqual([3, 2]);
		const moved = votedOptions(OPTIONS, "bounty", "rally");
		expect(moved.map((o) => o.votes)).toEqual([2, 2]);
		const same = votedOptions(OPTIONS, "rally", "rally");
		expect(same.map((o) => o.votes)).toEqual([3, 1]);
		const empty = OPTIONS.map((o) => ({ ...o, votes: 0 }));
		const clamped = votedOptions(empty, "bounty", "rally");
		expect(clamped.map((o) => o.votes)).toEqual([0, 1]);
	});
});

describe("news", () => {
	test("newest first, capped, bad posts left out", () => {
		const lines = legendsNewsFrom(
			profile([
				post("a", "Old", "2026-12-18T10:00:00.000Z"),
				post("b", "New", "2026-12-19T09:00:00.000Z"),
				{ id: "c", news: { title: "No date" } },
				{ news: post("d", "No id", "2026-12-19T08:00:00.000Z").news },
			])
		);
		expect(lines.map((l) => l.title)).toEqual(["New", "Old"]);
		expect(lines[0]?.text).toBe("New text");
		const many = Array.from({ length: 9 }, (_, i) =>
			post(`p${i}`, `Post ${i}`, `2026-12-1${i}T00:00:00.000Z`)
		);
		expect(legendsNewsFrom(profile(many))).toHaveLength(LEGENDS_NEWS_MAX);
	});

	test("a bad answer is no news", () => {
		expect(legendsNewsFrom(null)).toEqual([]);
		expect(legendsNewsFrom({ latest: "x" })).toEqual([]);
	});
});
