// What a server template means for a server (titantf/titan#690), in one
// place: which pool it plays, which plugin files are off, and what the
// server applies per map. Pure, so the rules are tested without a database
// (resolve.test.ts); the reads are in ./lookup.ts.
import type {
	ConfigPlugin,
	ResolvedConfig,
} from "@hype/contracts/staff-server-configs";
import {
	type ConfigsCurrentResponse,
	isSwitchablePlugin,
	type TemplateRef,
} from "@hype/game-contract";

/** What these rules read of a template. */
export interface TemplateRules<PoolId> {
	plugins: readonly ConfigPlugin[];
	poolId: PoolId | null;
}

/**
 * The pool a server plays: its template's pool wins over the pool staff gave
 * the server itself. A template without a pool leaves the server's own.
 */
export function poolOf<PoolId>(
	own: PoolId | null | undefined,
	template: TemplateRules<PoolId> | null | undefined
): PoolId | null {
	return template?.poolId ?? own ?? null;
}

/**
 * The plugin files a template has off: `<name>.smx` of every entry that is
 * off, except names below `disabled/` (a map config loads those; off is how
 * they already are) and the core plugins (titan-api, titan-server).
 */
export function templateOff(plugins: readonly ConfigPlugin[]): string[] {
	const out = new Map<string, string>();
	for (const { name, on } of plugins) {
		const file = `${name}.smx`;
		const below = name.toLowerCase().startsWith("disabled/");
		if (
			!(on || below || out.has(file.toLowerCase())) &&
			isSwitchablePlugin(file)
		) {
			out.set(file.toLowerCase(), file);
		}
	}
	return [...out.values()];
}

/**
 * What a server moves to `plugins/disabled/`: the files staff switched off on
 * the server, united with the template's (each once, never a core plugin).
 */
export function wantedOff(
	own: readonly string[],
	template: readonly ConfigPlugin[] | null | undefined
): string[] {
	const out = new Map<string, string>();
	for (const file of [...own, ...templateOff(template ?? [])]) {
		if (isSwitchablePlugin(file) && !out.has(file.toLowerCase())) {
			out.set(file.toLowerCase(), file);
		}
	}
	return [...out.values()];
}

/**
 * GET /configs/current from the resolved config of a server and map: every
 * setting, and only the plugins a mode pack or a map line decides (what holds
 * for the whole server is in GET /plugins/wanted).
 */
export function currentConfigs(
	resolved: Pick<ResolvedConfig, "plugins" | "settings">,
	template: TemplateRef | null
): ConfigsCurrentResponse {
	return {
		plugins: resolved.plugins
			.filter((entry) => entry.from === "pack" || entry.from === "map")
			.map((entry) => ({ name: entry.name, on: entry.value === "on" })),
		settings: resolved.settings.map(({ name, value }) => ({ name, value })),
		template,
	};
}
