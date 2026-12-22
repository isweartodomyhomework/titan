// Meme sounds (#1267, #1341): the viral meme Medic Calls and Battle Cries that
// go on sale only once their file is on FastDL, that the game offers for
// download, whose sources are credited next to the list, and whose first six
// items move from the generic clips to the real memes without losing their id.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ITEM_FUNCTION_FORMATS } from "@hype/contracts/staff-item-kinds";
import { mongoose, StoreItemModel } from "@hype/db";
import { shopCatalogFilter } from "../commerce/items";
import { RELEASED_CARDS } from "./card-series";
import { makeItem, setupInventoryDatabase } from "./inventory.fixtures";
import {
	ensureMemeSoundItems,
	fastDlUrl,
	MEME_SOUND_FIRST_ID,
	MEME_SOUND_ITEMS,
	onFastDl,
	REPLACED_MEME_FUNCTIONS,
	replaceOldMemeSounds,
} from "./meme-sounds";
import { RELEASED_ITEMS } from "./released-items";

setupInventoryDatabase();

const ROOT = join(import.meta.dir, "..", "..", "..", "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const filePath = (item: (typeof MEME_SOUND_ITEMS)[number]) =>
	`sound/Titan2.1/Content/Items/${item.type === "Medic Cry" ? 7 : 6}/${item.function}.mp3`;

/** A FastDL that has only `present` (file names without folder). */
const fakeFastDl =
	(present: string[], calls: string[] = []) =>
	(url: string) => {
		calls.push(url);
		const ok = present.some((name) => url.endsWith(`/${name}.mp3.bz2`));
		return Promise.resolve(new Response(null, { status: ok ? 200 : 404 }));
	};

describe("meme sounds (#1267, #1341)", () => {
	test("each item is a priced Medic Call or Battle Cry with its own legacy id", () => {
		const ids = MEME_SOUND_ITEMS.map((i) => i.legacyId);
		expect(new Set(ids).size).toBe(ids.length);
		expect(Math.min(...ids)).toBe(MEME_SOUND_FIRST_ID);
		const taken = new Set([
			...RELEASED_CARDS.map((c) => c.legacyId),
			...RELEASED_ITEMS.map((i) => i.legacyId),
		]);
		const sound = ITEM_FUNCTION_FORMATS.sound as RegExp;
		for (const item of MEME_SOUND_ITEMS) {
			expect(taken.has(item.legacyId)).toBe(false);
			expect(item.price).toBeGreaterThan(0);
			expect(sound.test(item.function)).toBe(true);
			expect(item.function.startsWith("meme_")).toBe(true);
			const prefix =
				item.type === "Medic Cry" ? "Medic Call: " : "Battle Cry: ";
			expect(item.name.startsWith(prefix)).toBe(true);
		}
		expect(MEME_SOUND_ITEMS.filter((i) => i.type === "Medic Cry")).toHaveLength(
			6
		);
		expect(
			MEME_SOUND_ITEMS.filter((i) => i.type === "Battle Call")
		).toHaveLength(8);
		const names = MEME_SOUND_ITEMS.map((i) => i.name);
		expect(names).toContain("Medic Call: Huh Cat");
		expect(new Set(names).size).toBe(names.length);
	});

	test("the FastDL file is the packed sound the game plays", () => {
		const huh = MEME_SOUND_ITEMS.find((i) => i.function === "meme_huh_cat");
		const horn = MEME_SOUND_ITEMS.find(
			(i) => i.function === "meme_mlg_airhorn"
		);
		expect(huh && fastDlUrl(huh)).toBe(
			"https://zeus.titan.tf/tf/sound/Titan2.1/Content/Items/7/meme_huh_cat.mp3.bz2"
		);
		expect(horn && fastDlUrl(horn)).toBe(
			"https://zeus.titan.tf/tf/sound/Titan2.1/Content/Items/6/meme_mlg_airhorn.mp3.bz2"
		);
	});

	test("titan-effects offers every file for download and the credits name each one", () => {
		const voice = read(
			"game/tf/addons/sourcemod/scripting/titan-effects/voice.sp"
		);
		const credits = read("game/custom/meme-sounds/CREDITS.md");
		for (const item of MEME_SOUND_ITEMS) {
			expect(voice).toContain(`"${filePath(item)}"`);
			expect(credits).toContain(filePath(item));
		}
		// A changed sound gets a new file name: FastDL never replaces a file.
		for (const old of REPLACED_MEME_FUNCTIONS) {
			expect(MEME_SOUND_ITEMS.some((i) => i.function === old)).toBe(false);
			expect(voice).not.toContain(`/${old}.mp3"`);
		}
	});

	test("a failed or missing FastDL file keeps the item off sale", async () => {
		const failing = () => Promise.reject(new Error("offline"));
		expect(await onFastDl(MEME_SOUND_ITEMS, failing)).toEqual([]);
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, fakeFastDl([]))).toBe(
			0
		);
		expect(
			await StoreItemModel.countDocuments({ legacyId: MEME_SOUND_FIRST_ID })
		).toBe(0);
	});

	test("ensure adds the items whose file is on FastDL once, then asks FastDL nothing", async () => {
		const calls: string[] = [];
		const fetcher = fakeFastDl(["meme_huh_cat", "meme_cheems_bonk"], calls);
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, fetcher)).toBe(2);
		const huh = await StoreItemModel.findOne({
			function: "meme_huh_cat",
		}).lean();
		expect(huh?.type).toBe("Medic Cry");
		expect(huh?.name).toBe("Medic Call: Huh Cat");
		expect(
			await StoreItemModel.countDocuments({
				...shopCatalogFilter,
				function: { $in: ["meme_huh_cat", "meme_cheems_bonk"] },
			})
		).toBe(2);
		const all = fakeFastDl(
			MEME_SOUND_ITEMS.map((i) => i.function),
			calls
		);
		calls.length = 0;
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, all)).toBe(12);
		expect(calls).toHaveLength(12);
		calls.length = 0;
		expect(await ensureMemeSoundItems(MEME_SOUND_ITEMS, all)).toBe(0);
		expect(calls).toHaveLength(0);
	});

	test("an owned item on an old clip gets its new sound once the file is on FastDL, keeping its id", async () => {
		const old = await makeItem({
			description: 'Replaces your MEDIC! voice line with a confused "Huh?".',
			function: "meme_huh",
			legacyId: MEME_SOUND_FIRST_ID,
			name: "Medic Call: Huh?",
			quality: "Uncommon",
			type: "Medic Cry",
		});
		const edited = await makeItem({
			function: "staff_pick",
			legacyId: MEME_SOUND_FIRST_ID + 5,
			name: "Battle Cry: Staff Pick",
			type: "Battle Call",
		});
		expect(await replaceOldMemeSounds(MEME_SOUND_ITEMS, fakeFastDl([]))).toBe(
			0
		);
		const ready = fakeFastDl(MEME_SOUND_ITEMS.map((i) => i.function));
		expect(await replaceOldMemeSounds(MEME_SOUND_ITEMS, ready)).toBe(1);
		const row = await StoreItemModel.findById(old._id).lean();
		expect(row?.legacyId).toBe(MEME_SOUND_FIRST_ID);
		expect(row?.function).toBe("meme_huh_cat");
		expect(row?.name).toBe("Medic Call: Huh Cat");
		expect(row?.description).toContain("Huh?");
		const backups = mongoose.connection.collection("data_migration_backups");
		const backup = await backups.findOne({ docId: old._id });
		expect(backup?.before?.function).toBe("meme_huh");
		// Not one of the replaced clips: a staff edit stays.
		const kept = await StoreItemModel.findById(edited._id).lean();
		expect(kept?.function).toBe("staff_pick");
		const calls: string[] = [];
		expect(
			await replaceOldMemeSounds(MEME_SOUND_ITEMS, fakeFastDl([], calls))
		).toBe(0);
		expect(calls).toHaveLength(0);
	});
});
