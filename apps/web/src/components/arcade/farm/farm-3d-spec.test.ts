import { describe, expect, test } from "bun:test";
import {
	cropPieces,
	FARM_BED,
	FARM_BUCKET,
	FARM_CROPS,
	FARM_YARD,
	farmModels,
} from "./farm-3d-spec";

const MODEL_PATH = /^[a-z0-9_]+(\/[a-z0-9_]+)+$/;

describe("Titan Farm in 3D", () => {
	test("every crop grows through four stages, each with something in it", () => {
		for (const [id, stages] of Object.entries(FARM_CROPS)) {
			expect(stages.length, id).toBe(4);
			for (const stage of stages) {
				expect(stage.length, id).toBeGreaterThan(0);
			}
		}
	});

	test("every piece names a model path the asset host serves and has a size", () => {
		const pieces = [
			...FARM_YARD,
			...Object.values(FARM_CROPS).flatMap((stages) => stages.flat()),
		];
		for (const piece of pieces) {
			expect(piece.model).toMatch(MODEL_PATH);
			expect(piece.height).toBeGreaterThan(0);
		}
	});

	test("the model list holds the bed, the bucket, the yard and every crop", () => {
		const models = farmModels();
		expect(models).toContain(FARM_BED.model);
		expect(models).toContain(FARM_BUCKET);
		for (const piece of FARM_YARD) {
			expect(models).toContain(piece.model);
		}
		for (const piece of cropPieces("squash", 3)) {
			expect(models).toContain(piece.model);
		}
		expect(new Set(models).size).toBe(models.length);
	});

	test("a crop the farm does not know grows as squash", () => {
		expect(cropPieces("mystery", 2)).toEqual(cropPieces("squash", 2));
	});
});
