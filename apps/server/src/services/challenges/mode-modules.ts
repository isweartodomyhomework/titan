// Objectives of one game mode (@hype/contracts/game-modes) need a row in
// law_modules like every other objective: contract tasks and challenges point
// at it. The `law-ensure-mode-modules` job adds the missing ones; a text
// staff changed stays.
import { GAME_MODE_OBJECTIVES } from "@hype/contracts/game-modes";
import { LawModuleModel } from "@hype/db";

export async function ensureModeModules(): Promise<{ created: string[] }> {
	const codes = Object.keys(GAME_MODE_OBJECTIVES);
	const have = new Set(
		await LawModuleModel.distinct("code", { code: { $in: codes } })
	);
	const created = codes.filter((code) => !have.has(code));
	await Promise.all(
		created.map((code) =>
			LawModuleModel.updateOne(
				{ code },
				{
					$setOnInsert: {
						description: GAME_MODE_OBJECTIVES[code]?.description ?? "",
						special: "-",
					},
				},
				{ upsert: true }
			)
		)
	);
	return { created };
}
