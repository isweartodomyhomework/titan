// Rendering @mentions (#770): a mention links to the player under the name
// they have now; unknown handles stay as typed.
import { describe, expect, test } from "bun:test";
import { mentionToken } from "@hype/contracts/mentions";
import { mongoose } from "@hype/db";

import {
	linkMentions,
	type MentionDirectory,
	type MentionTarget,
	mentionAttributes,
	mentionedUserIds,
} from "./mention-links";

const SID = "76561198000000101";
const target: MentionTarget = {
	name: "New [Name]",
	steamId: SID,
	userId: new mongoose.Types.ObjectId(),
};
const directory: MentionDirectory = {
	accounts: new Map([[SID, target]]),
	handles: new Map([
		["pal", target],
		[SID, target],
	]),
};
const link = `[@New \\[Name\\]](/u/${SID} "mention")`;

const forumHref = (id: string) => `/profiles/${id}`;
const mark = (href: string) => ({ href, title: "mention" });

describe("linkMentions", () => {
	test("a picked player shows the name they have now", () => {
		const text = `gg ${mentionToken("Old", SID)}!`;
		expect(linkMentions(text, directory)).toBe(`gg ${link}!`);
	});

	test("typed handles link too, in any case", () => {
		const out = linkMentions("hi @PAL and @pal", directory);
		expect(out).toBe(`hi ${link} and ${link}`);
	});

	test("an unknown handle stays; an unknown pick keeps its written name", () => {
		const other = "76561198000000202";
		const text = `@nobody ${mentionToken("Gone", other)}`;
		const out = linkMentions(text, directory);
		expect(out).toBe(`@nobody [@Gone](/u/${other} "mention")`);
	});

	test("code and e-mail addresses stay; the forum links its own way", () => {
		const text = "`@pal` mail a@pal.io";
		expect(linkMentions(text, directory)).toBe(text);
		const forum = linkMentions("@pal", directory, forumHref);
		expect(forum).toBe(`[@New \\[Name\\]](/profiles/${SID} "mention")`);
	});
});

describe("mentionAttributes", () => {
	test("a mention link to a profile gets the mention class", () => {
		for (const href of [`/u/${SID}`, `/profiles/${SID}`]) {
			expect(mentionAttributes(mark(href))).toEqual({ class: "mention", href });
		}
	});

	test("other links keep their title or lose only the marker", () => {
		const shop = { href: "/shop", title: "Shop" };
		expect(mentionAttributes(shop)).toEqual(shop);
		const away = "https://x.test";
		expect(mentionAttributes(mark(away))).toEqual({ href: away });
	});
});

describe("mentionedUserIds", () => {
	test("each player once, however often they are named", async () => {
		const text = `@pal ${mentionToken("x", SID)} @${SID} @nobody`;
		const ids = await mentionedUserIds(text, directory);
		expect(ids.map(String)).toEqual([String(target.userId)]);
	});
});
