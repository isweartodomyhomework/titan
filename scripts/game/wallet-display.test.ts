// Wallet display never wraps or shows a minus (titantf/titan#816). The 32-bit srcds
// parses snapshot text with strtoul, so a cent count past 4,294,967,295 read through
// StringToInt became -1 and the wallet showed "-$0.01". The API's int natives clamp,
// and every wallet balance display formats the decimal text instead of a cell.
// Source pins; the SourcePawn cases live in tests/test-titan-economy.sp. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SCRIPTING = join(
	import.meta.dir,
	"..",
	"..",
	"game",
	"tf",
	"addons",
	"sourcemod",
	"scripting"
);
const read = (rel: string) => readFileSync(join(SCRIPTING, rel), "utf8");
const SOURCE = /\.(?:sp|inc)$/u;
const WRAPPING_READ = /SetNativeCellRef\(\d, StringToInt\(/u;
const MINUS_LITERAL = /["']-["']/u;
const WALLET_CELL_READ =
	/(?:TitanAPI_GetInt|Cache_Int)\([^;]*"wallet\.credits"/u;

const walk = (dir: string): string[] =>
	readdirSync(dir).flatMap((name) => {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) {
			return walk(path);
		}
		return SOURCE.test(name) ? [path] : [];
	});

const body = (source: string, signature: string) => {
	const start = source.indexOf(signature);
	expect(start).toBeGreaterThanOrEqual(0);
	const end = source.indexOf("\n}\n", start);
	return source.slice(start, end);
};

// Files that read the wallet as a cell for logic only (enough to buy, cooldown checks).
// A clamped cellmax still compares right; none of them show the number.
const LOGIC_READS = new Set([
	"include/titan/casino.inc",
	"titan-contracts/globals.sp",
	"titan-economy/wallet.sp",
	"titan-store/globals.sp",
]);

describe("wallet display (#816)", () => {
	test("the API's int natives clamp instead of wrapping", () => {
		const natives = read("titan-api/natives.sp");
		for (const name of [
			"Native_GetInt",
			"Native_GetServerInt",
			"Native_GetSetting",
		]) {
			const fn = body(natives, `public any ${name}(`);
			expect(fn).toContain("Titan_StringToIntClamped(value)");
			expect(fn).not.toMatch(WRAPPING_READ);
		}
		expect(read("titan-api.sp")).toContain("#include <titan/common/number>");
	});

	test("the balance formatter has no minus path", () => {
		const format = read("include/titan/common/format.inc");
		const fn = body(format, "stock void Titan_FormatBalance(");
		expect(fn).not.toMatch(MINUS_LITERAL);
		expect(fn).toContain('"$0.00"');
	});

	test("only logic reads take the wallet as a cell", () => {
		const offenders = walk(SCRIPTING)
			.map((path) => relative(SCRIPTING, path).replaceAll("\\", "/"))
			.filter((rel) => !rel.startsWith("tests/"))
			.filter((rel) => WALLET_CELL_READ.test(read(rel)))
			.filter((rel) => !LOGIC_READS.has(rel));
		expect(offenders).toEqual([]);
	});

	test("every wallet balance display formats the decimal text", () => {
		const wallet = read("titan-economy/wallet.sp");
		expect(body(wallet, "static bool Wallet_BalanceText(")).toContain(
			"Titan_FormatBalance(cents, out, maxlen)"
		);
		const balance = body(wallet, "public Action Command_Balance(");
		expect(balance).toContain("Wallet_BalanceText(");
		expect(balance).not.toContain("Titan_FormatCredits(");
		expect(balance).not.toContain("g_iCredits");

		const store = body(read("titan-items/store.sp"), "void Store_Menu(");
		expect(store).toContain('TitanAPI_GetString(client, "wallet.credits"');
		expect(store).toContain("Titan_FormatBalance(");

		expect(read("titan-players/profile.sp")).toContain(
			"Titan_FormatBalance(g_Player[target].credits"
		);
		expect(read("titan-players/cache.sp")).toContain(
			'TitanAPI_GetString(client, "wallet.credits", c.credits'
		);
		expect(read("titan-chat/cache.sp")).toContain(
			"c.dollars = Titan_BalanceDollars(balance)"
		);
		expect(read("titan-chat/format.sp")).toContain(
			"Format_Big(client, g_Cache[client].dollars"
		);
	});

	test("the SourcePawn cases cover a balance past 32 bits", () => {
		const tests = read("tests/test-titan-economy.sp");
		expect(tests).toContain(
			'Tests_Run("Titan_FormatBalance", Test_FormatBalance)'
		);
		expect(tests).toContain('"$1,234,567,890.12"');
		expect(tests).toContain('Titan_FormatBalance("-1", text, sizeof(text));');
		expect(tests).toContain(
			'Tests_Run("Titan_StringToIntClamped", Test_StringToIntClamped)'
		);
	});
});
