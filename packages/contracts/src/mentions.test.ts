import { describe, expect, test } from "bun:test";

import {
	MENTION_MAX,
	mapMentions,
	mentionQueryAt,
	mentionSearchTerm,
	mentionToken,
	plainMentions,
	readMentions,
	replaceMentionQuery,
	settledMentionQuery,
	stepPick,
} from "./mentions";

const ID = "76561198000000001";
const OTHER = "76561198000000002";

describe("mentionToken", () => {
	test("a picked player is stored by account", () => {
		expect(mentionToken("Some Player", ID)).toBe(`@[Some Player](/u/${ID})`);
	});

	test("brackets and Markdown in a name are escaped", () => {
		expect(mentionToken("[TF] a_b*", ID)).toBe(
			`@[\\[TF\\] a\\_b\\*](/u/${ID})`
		);
	});

	test("a blank name falls back to the id", () => {
		expect(mentionToken(" \n ", ID)).toBe(`@[${ID}](/u/${ID})`);
	});
});

describe("readMentions", () => {
	test("reads stored mentions with any name back", () => {
		const names = ["Some Player", "[TF] a_b*", "Ünïcødé 名前", "a ] b"];
		for (const name of names) {
			expect(readMentions(`hi ${mentionToken(name, ID)} !`)).toEqual([
				{ kind: "account", name, steamId: ID },
			]);
		}
	});

	test("reads typed handles, old ids and SteamIDs", () => {
		expect(readMentions("@alice, @1234 and @76561198000000002")).toEqual([
			{ handle: "alice", kind: "handle" },
			{ handle: "1234", kind: "handle" },
			{ handle: OTHER, kind: "handle" },
		]);
	});

	test("each player once, at most the limit", () => {
		const token = mentionToken("A", ID);
		expect(readMentions(`${token} ${token} @Bob @bob`)).toHaveLength(2);
		const many = Array.from({ length: 20 }, (_, i) => `@user${i}`).join(" ");
		expect(readMentions(many)).toHaveLength(MENTION_MAX);
	});

	test("an address, a path or code is not a mention", () => {
		expect(
			readMentions(
				"me@site.tf /a/@b `@code` [@label](/x)\n```\n@fenced\n```"
			)
		).toEqual([]);
	});
});

describe("mapMentions and plainMentions", () => {
	test("keeps the text around a handle", () => {
		expect(
			mapMentions("hi @bob!", (m) =>
				m.kind === "handle" ? `<${m.handle}>` : null
			)
		).toBe("hi <bob>!");
	});

	test("plain text shows the name", () => {
		expect(plainMentions(`gg ${mentionToken("[TF] Bob", ID)} @al`)).toBe(
			"gg @[TF] Bob @al"
		);
	});
});

describe("the @ picker", () => {
	test("finds the query before the caret", () => {
		expect(mentionQueryAt("hi @Bo", 6)).toEqual({
			end: 6,
			query: "Bo",
			start: 3,
		});
		expect(mentionQueryAt("@", 1)).toEqual({ end: 1, query: "", start: 0 });
		expect(mentionQueryAt("hi @John Sm", 11)?.query).toBe("John Sm");
		expect(mentionQueryAt("@Ünï", 4)?.query).toBe("Ünï");
	});

	test("no query in an address, after a new line or two spaces", () => {
		expect(mentionQueryAt("me@site", 7)).toBeNull();
		expect(mentionQueryAt("@bob\nhi", 7)).toBeNull();
		expect(mentionQueryAt("@bob  x", 7)).toBeNull();
		expect(mentionQueryAt("no at", 5)).toBeNull();
	});

	test("the pick replaces the typed query", () => {
		const token = mentionToken("Bob Smith", ID);
		expect(
			replaceMentionQuery("hi @Bob S", { end: 9, start: 3 }, token)
		).toEqual({ caret: 3 + token.length + 1, text: `hi ${token} ` });
		expect(
			replaceMentionQuery("@bo and", { end: 3, start: 0 }, token).text
		).toBe(`${token} and`);
	});

	test("arrows wrap", () => {
		expect(stepPick(0, 3, -1)).toBe(2);
		expect(stepPick(2, 3, 1)).toBe(0);
		expect(stepPick(0, 0, 1)).toBe(0);
	});

	test("a blank query searches nothing", () => {
		expect(mentionSearchTerm("  ")).toBeNull();
		expect(mentionSearchTerm("Bob ")).toBe("Bob");
	});

	test("a phone keyboard composing @name gives one mention, no doubled text (#911)", () => {
		// Gboard composes the whole word: each step is the box while composing.
		let text = "gg ";
		const searched: string[] = [];
		for (const step of ["@", "@n", "@na", "@nam", "@name"]) {
			text = `gg ${step}`;
			const query = settledMentionQuery(true, text, text.length);
			if (query) {
				searched.push(query.query);
			}
		}
		// Nothing searched or inserted while the word was composing.
		expect(searched).toEqual([]);
		// compositionend: now the picker reads the word once.
		const query = settledMentionQuery(false, text, text.length);
		expect(query).toEqual({ end: 8, query: "name", start: 3 });
		if (!query) {
			throw new Error("no query");
		}
		const token = mentionToken("Name Here", ID);
		const picked = replaceMentionQuery(text, query, token);
		expect(picked.text).toBe(`gg ${token} `);
		expect(readMentions(picked.text)).toEqual([
			{ kind: "account", name: "Name Here", steamId: ID },
		]);
		expect(picked.text.includes("@name")).toBe(false);
		expect(picked.text.split("@").length - 1).toBe(1);
	});
});
