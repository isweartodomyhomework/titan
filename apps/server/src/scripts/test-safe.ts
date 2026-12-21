#!/usr/bin/env bun
/**
 * Dev/test only: the active Break the Safe for e2e proof flows (#1199).
 *
 *   HYPE_TEST_SESSIONS=true bun src/scripts/test-safe.ts --user u06 --lucky 100 --spare 15
 *
 * Gives the demo user `--lucky` lucky coins (ledger row "seed.demo"), then
 * prints JSON { code, safeId, spare }: the active safe's code and `--spare`
 * untried codes that do not open it. Refuses wherever test sessions are
 * refused (NODE_ENV production, https auth origin, no opt-in).
 */
import { randomInt } from "node:crypto";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
	options: {
		lucky: { default: "0", type: "string" },
		spare: { default: "10", type: "string" },
		user: { type: "string" },
	},
});

process.env.JOBS_ENABLED = "false";
const { ENV } = await import("../env.server");
const { assertTestSessionsAllowed } = await import("./lib/test-session");
try {
	assertTestSessionsAllowed(ENV);
} catch (error) {
	console.error((error as Error).message);
	process.exit(1);
}

const { createDb, mongoose, SafeAttemptModel, SafeModel, UserModel } =
	await import("@hype/db");
const { credit } = await import("@hype/db/lib/wallet");
const { DEMO_PEOPLE, demoSteamId } = await import("./seed-demo/data");

const CODES = 10_000;

async function giveLucky(key: string, amount: number) {
	const index = DEMO_PEOPLE.findIndex((p) => p.key === key);
	const steamId = index >= 0 ? demoSteamId(index) : key;
	const user = await UserModel.findOne({ steamId }).lean<{ _id: unknown }>();
	if (!user) {
		throw new Error(`No demo user ${key}: seed first`);
	}
	await credit(String(user._id), "luckycoins", amount, {
		reason: "seed.demo",
		ref: { type: "Seed" },
	});
}

let exit = 0;
try {
	await createDb(ENV, { appName: "hype-test-safe" });
	const lucky = Number(args.lucky);
	if (args.user && lucky > 0) {
		await giveLucky(args.user, lucky);
	}
	const safe = await SafeModel.findOne({ status: "active" })
		.select("+code")
		.lean<{ _id: unknown; code: number }>();
	if (!safe) {
		throw new Error("No active safe: seed first");
	}
	const tried = new Set(
		(
			await SafeAttemptModel.find({ safeId: String(safe._id) })
				.select("code")
				.lean<{ code: number }[]>()
		).map((a) => a.code)
	);
	// Random untried codes, as the batch would pick them (test data only).
	const want = Math.min(Number(args.spare), CODES - tried.size - 1);
	const spare = new Set<number>();
	while (spare.size < want) {
		const code = randomInt(CODES);
		if (code !== safe.code && !tried.has(code)) {
			spare.add(code);
		}
	}
	console.log(
		JSON.stringify({
			code: safe.code,
			safeId: String(safe._id),
			spare: [...spare],
		})
	);
} catch (error) {
	console.error((error as Error).message);
	exit = 1;
} finally {
	await mongoose.disconnect();
}
process.exit(exit);
