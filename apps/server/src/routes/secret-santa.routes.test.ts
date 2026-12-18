// HTTP tests for /api/secret-santa: what a signed-out visitor and a new
// account get, validation, joining with a gift (matched as soon as a second
// player is in), and one event played to opening by three players with the
// anonymity of every response before opening day. Staff:
// secret-santa-staff.routes.test.ts.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";

import { clearTestDatabase, SERVER_TEST_DB_URL } from "../testing/db";
// Type-only: erased, so the harness loads after the environment is set.
import type { TestUser } from "./secret-santa/test-harness";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { mongoose, ProfileModel, SecretSantaEntryModel } = await import(
	"@hype/db"
);
const {
	call,
	closeJoining,
	giveItems,
	inOrder,
	makeEventAt,
	makeUser,
	matchedTrio,
	moveTo,
	santa,
	traceOf,
} = await import("./secret-santa/test-harness");

beforeAll(async () => {
	await mongoose.connection.asPromise();
}, 60_000);
beforeEach(async () => {
	await clearTestDatabase();
});
afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

/** Every JSON a player can read, as one string. */
async function everythingFor(user: TestUser): Promise<string> {
	const parts = [
		(await santa("GET", "/state", user)).text,
		(await santa("GET", "/giftable", user)).text,
		(await call("GET", "/core/notifications", user)).text,
		(await call("GET", "/core/me", user)).text,
		(await call("GET", "/core/viewer", user)).text,
		(await santa("GET", "/admin/overview", user)).text,
	];
	return parts.join("\n");
}

/** No id, SteamID, name or avatar of `of` anywhere in `text`. */
const expectNoTrace = (text: string, of: TestUser) =>
	expect(traceOf(text, of)).toEqual([]);

const putGift = async (user: TestUser, count = 1) =>
	santa("PUT", "/gift", user, {
		body: { card: "", items: await giveItems(user, count), paper: "kraft" },
	});

describe("signed out and new accounts", () => {
	test("the page state is public, every action needs a session", async () => {
		await makeEventAt("join");
		const state = await santa("GET", "/state", null);
		expect(state.status).toBe(200);
		expect(state.json.viewer).toBeNull();
		expect(state.json.event).toMatchObject({
			joinedCount: 0,
			minItemValueCents: 500,
			stage: "join",
		});
		const routes = [
			["GET", "/giftable"],
			["PUT", "/gift"],
			["DELETE", "/gift"],
			["POST", "/parcel/open"],
			["GET", "/admin/overview"],
		] as const;
		await inOrder(routes, async ([method, path]) => {
			const res = await santa(method, path, null, {
				body: method === "GET" || method === "DELETE" ? undefined : {},
			});
			expect(res.status).toBe(401);
		});
	});

	test("a brand new account joins by putting a gift in; the second player makes a pair", async () => {
		await makeEventAt("join");
		const [first, second, third] = [
			await makeUser(),
			await makeUser(),
			await makeUser(),
		] as [TestUser, TestUser, TestUser];
		const before = await santa("GET", "/state", first);
		expect(before.json.viewer).toMatchObject({ entry: null, outgoing: null });
		const joined = await putGift(first);
		expect(joined.status).toBe(200);
		expect(joined.json.viewer.entry.state).toBe("waiting");
		expect(joined.json.viewer.outgoing).toMatchObject({
			canChange: true,
			canUnwrap: true,
			state: "wrapped",
		});
		expect(joined.json.event.joinedCount).toBe(1);
		// The second gift pairs both players in the same request.
		const paired = await putGift(second);
		expect(paired.json.viewer.entry.state).toBe("matched");
		expect(paired.json.viewer.recipient).toBeNull();
		expect((await santa("GET", "/state", first)).json.viewer.entry.state).toBe(
			"matched"
		);
		// A matched gift can be swapped, not taken back.
		const back = await santa("DELETE", "/gift", first);
		expect(back.status).toBe(409);
		expect(back.json.error.code).toBe("GIFT_MATCHED");
		const swapped = await putGift(first, 2);
		expect(swapped.status).toBe(200);
		expect(swapped.json.viewer.outgoing.items).toHaveLength(2);
		expect(swapped.json.viewer.outgoing.canUnwrap).toBe(false);
		// The third waits alone and can still take the gift back.
		expect((await putGift(third)).json.viewer.entry.state).toBe("waiting");
		const left = await santa("DELETE", "/gift", third);
		expect(left.status).toBe(200);
		expect(left.json.viewer.entry).toBeNull();
		expect(left.json.viewer.outgoing).toBeNull();
		expect((await santa("GET", "/giftable", third)).json.total).toBe(1);
		expect(await SecretSantaEntryModel.countDocuments({})).toBe(2);
	});

	test("joining is closed before 1 Dec and after the cutoff", async () => {
		await makeEventAt("upcoming");
		const player = await makeUser();
		const early = await putGift(player);
		expect(early.status).toBe(409);
		expect(early.json.error.code).toBe("GIFT_CLOSED");
		await moveTo("waiting");
		const late = await putGift(player);
		expect(late.json.error.code).toBe("GIFT_CLOSED");
		expect(await SecretSantaEntryModel.countDocuments({})).toBe(0);
	});

	test("validation and the idempotency key", async () => {
		await makeEventAt("join");
		const player = await makeUser();
		const gift = (payload: unknown, giftKey?: string | null) =>
			santa("PUT", "/gift", player, { body: payload, key: giftKey });
		const six = Array.from(
			{ length: 6 },
			(_, i) => `0123456789abcdef0123456${i}`
		);
		const over = await gift({ card: "", items: six, paper: "kraft" });
		expect(over.status).toBe(400);
		expect(over.json.error).toMatchObject({
			code: "GIFT_SIZE",
			message: "A gift holds 1 to 5 items.",
		});
		expect((await gift({ card: "", items: [], paper: "kraft" })).status).toBe(
			400
		);
		expect(
			(await gift({ card: "", items: ["x"], paper: "kraft" })).status
		).toBe(400);
		expect(
			(await gift({ card: "", items: six.slice(0, 1), paper: "glitter" }))
				.status
		).toBe(400);
		expect(
			(
				await gift({
					card: "c".repeat(501),
					items: six.slice(0, 1),
					paper: "kraft",
				})
			).status
		).toBe(400);
		const body = { card: "", items: await giveItems(player), paper: "kraft" };
		const noKey = await gift(body, null);
		expect(noKey.status).toBe(400);
		expect(noKey.json.error.code).toBe("IDEMPOTENCY_KEY_REQUIRED");
		const key = crypto.randomUUID();
		expect((await gift(body, key)).status).toBe(200);
		expect((await gift(body, key)).status).toBe(200);
		expect(await SecretSantaEntryModel.countDocuments({})).toBe(1);
	});
});

describe("an event from joining to opening", () => {
	test("5 items fit in a parcel; 6 do not and nothing is taken", async () => {
		const { giver } = await matchedTrio();
		const items = await giveItems(giver, 6);
		const wrap = (ids: string[]) =>
			santa("PUT", "/gift", giver, {
				body: { card: "", items: ids, paper: "pine" },
			});
		const over = await wrap(items);
		expect(over.status).toBe(400);
		expect(over.json.error.code).toBe("GIFT_SIZE");
		const ok = await wrap(items.slice(1));
		expect(ok.status).toBe(200);
		expect(ok.json.viewer.outgoing.items).toHaveLength(5);
	});

	test("nobody learns who they give to before opening day, nor their Santa before opening", async () => {
		const { giver, recipient, third } = await matchedTrio();
		const giverState = await santa("GET", "/state", giver);
		expect(giverState.json.viewer.entry.state).toBe("matched");
		expect(giverState.json.viewer.recipient).toBeNull();
		expect(giverState.json.viewer.incoming).toBeNull();
		expectNoTrace(await everythingFor(giver), recipient);
		expectNoTrace(await everythingFor(recipient), giver);

		// Joining closes: gifts are locked in, still secret.
		await closeJoining();
		const waiting = await santa("GET", "/state", giver);
		expect(waiting.json.event.stage).toBe("waiting");
		expect(waiting.json.viewer.outgoing.canChange).toBe(false);
		expect(waiting.json.viewer.recipient).toBeNull();
		expectNoTrace(await everythingFor(giver), recipient);
		expectNoTrace(await everythingFor(recipient), giver);
		expect(
			(await santa("POST", "/parcel/open", recipient)).json.error.code
		).toBe("NOT_OPEN_YET");
		expect((await santa("DELETE", "/gift", giver)).json.error.code).toBe(
			"GIFT_CLOSED"
		);

		// Opening day: the giver sees who they gave to; the Santa stays secret
		// until the parcel is opened.
		await moveTo("open");
		const day = await santa("GET", "/state", giver);
		expect(day.json.viewer.recipient.name).toBe(recipient.name);
		expect(day.json.viewer.recipient.profileHref).toBe(
			`/u/${recipient.steamId}`
		);
		const shelf = await santa("GET", "/state", recipient);
		expect(shelf.json.viewer.incoming).toMatchObject({
			canOpen: true,
			card: null,
			items: null,
			paper: "pine",
			santa: null,
			state: "wrapped",
		});
		expectNoTrace(await everythingFor(recipient), giver);
		const opened = await santa("POST", "/parcel/open", recipient);
		expect(opened.status).toBe(200);
		expect(opened.json.viewer.incoming.santa.name).toBe(giver.name);
		expect(opened.json.viewer.incoming.card).toBe(`from ${giver.name}`);
		expect(opened.json.viewer.incoming.items).toHaveLength(2);
		const again = await santa("POST", "/parcel/open", recipient);
		expect(again.status).toBe(200);
		expect((await santa("GET", "/giftable", recipient)).json.total).toBe(2);
		// The third player has not opened: their Santa (the recipient) stays secret.
		expectNoTrace((await santa("GET", "/state", third)).text, recipient);
	});

	test("a private profile takes part; the Santa gets no profile link", async () => {
		const { giver, recipient } = await matchedTrio();
		await ProfileModel.updateOne(
			{ userId: recipient.id },
			{ $set: { "settings.privateProfile": true } }
		);
		await closeJoining();
		await moveTo("open");
		const state = await santa("GET", "/state", giver);
		expect(state.json.viewer.recipient.name).toBe(recipient.name);
		expect(state.json.viewer.recipient.profileHref).toBeNull();
		expect(state.text).not.toContain(recipient.steamId);
	});
});
