// Title items have a picture (#1171): new titles are made with the name tag,
// and the sweep gives it to titles made without one, keeping uploaded art.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { StoreItemModel } = await import("@hype/db");
await import("../../services");
const { TITLE_ITEM_IMAGE, TITLE_ITEM_TYPE } = await import(
	"@hype/contracts/player-titles"
);
const { ensureTitleDefinition } = await import("./grants");
const { giveTitlesTheirPicture } = await import("./item-art");

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
});

const imageOf = async (name: string) =>
	(await StoreItemModel.findOne({ name }).lean())?.image;

describe("title item pictures", () => {
	test("a new title is made with the name tag", async () => {
		await ensureTitleDefinition({
			color: "#e7b53b",
			key: "role.admin",
			text: "Admin",
		});
		expect(await imageOf("Title: Admin")).toBe(TITLE_ITEM_IMAGE);
	});

	test("titles without a picture get the name tag, others keep theirs", async () => {
		await StoreItemModel.collection.insertMany([
			{ image: "", name: "Title: Contributor", type: TITLE_ITEM_TYPE },
			{ name: "Title: Titan+", type: TITLE_ITEM_TYPE },
			{
				image: "/assets/images/items/unknown.png",
				name: "Title: Crowd Pleaser",
				type: TITLE_ITEM_TYPE,
			},
			{
				image: "images/items/custom/gold.png",
				name: "Title: Gold",
				type: TITLE_ITEM_TYPE,
			},
			{ image: "", name: "Hud Title: Hi", type: "Hud Title" },
		]);
		expect(await giveTitlesTheirPicture()).toEqual({ updated: 3 });
		expect(await imageOf("Title: Contributor")).toBe(TITLE_ITEM_IMAGE);
		expect(await imageOf("Title: Titan+")).toBe(TITLE_ITEM_IMAGE);
		expect(await imageOf("Title: Crowd Pleaser")).toBe(TITLE_ITEM_IMAGE);
		expect(await imageOf("Title: Gold")).toBe("images/items/custom/gold.png");
		expect(await imageOf("Hud Title: Hi")).toBe("");
		expect(await giveTitlesTheirPicture()).toEqual({ updated: 0 });
	});
});
