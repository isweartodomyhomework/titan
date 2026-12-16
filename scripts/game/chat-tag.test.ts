// One chat tag and titan's own wording (titantf/titan#664, #682): setup.sh
// builds titan-chattag and installs every phrase file, and the phrases only
// use colours the plugin knows. Source pins. `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const GAME = join(import.meta.dir, "..", "..", "game");
const read = (rel: string) => readFileSync(join(GAME, rel), "utf8");
const setup = read("server/setup.sh");
const addons = read("server/setup-addons.sh");
const plugin = read("server/plugins/titan-chattag.sp");
const PHRASES =
	/sourcemod\/translations\/\{(?<names>[a-z,-]+)\}\.phrases\.txt "\$SM\/translations\/"/u;
const COLOUR = /\{(?<name>titan[a-z0-9]*)\}/gu;
const names = PHRASES.exec(addons)?.groups?.names.split(",") ?? [];

describe("chat tag and wording", () => {
	test("setup.sh always builds titan-chattag", () => {
		expect(setup).toContain("own=(titan-mapfetch titan-chattag)");
	});

	test("setup installs the phrases, and the stock copy keeps them", () => {
		expect(names).toContain("nominations");
		expect(names).toContain("rockthevote");
		expect(names).toContain("ultimate-mapchooser");
		expect(setup).toContain(
			'cp -rn "$BUILD/sm/addons/sourcemod/translations/." "$SM/translations/"'
		);
	});

	test("every colour in the phrases is one titan-chattag turns into a colour", () => {
		let found = 0;
		for (const name of names) {
			const text = read(`tf/addons/sourcemod/translations/${name}.phrases.txt`);
			for (const match of text.matchAll(COLOUR)) {
				expect(plugin).toContain(`{"${match.groups?.name}", "`);
				found += 1;
			}
		}
		expect(found).toBeGreaterThan(0);
	});
});
