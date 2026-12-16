// Resolves the assets a mode's plugins and configs name to files under a
// content root (scan.ts finds them), following models to their companion
// files and materials, and materials to their textures. Files of the stock
// game and of packs the player already has are left out.
import type { ContentLookup, FoundFile } from "./scan";
import {
	type MdlReferences,
	MODEL_COMPANIONS,
	parseMdlReferences,
	parsePcfReferences,
	parseVmtReferences,
} from "./source-formats";

const MODEL_RE = /\.mdl$/iu;
const VMT_RE = /\.vmt$/iu;
const PCF_RE = /\.pcf$/iu;
const REGEX_CHARS_RE = /[.+^${}()|[\]\\]/gu;
const WILDCARD_RE = /\*/gu;
const STEM_SUFFIX = ".*";

/**
 * Pattern text for each folder and the name of a wildcard reference.
 * `<name>.*` is a model or material named without its extension; a number may
 * follow, which is how plugins name gibs (`gib%i.mdl`).
 */
function referenceSegments(ref: string): string[] {
	const lower = ref.toLowerCase();
	const stem = lower.endsWith(STEM_SUFFIX);
	const base = stem ? lower.slice(0, -STEM_SUFFIX.length) : lower;
	const segments = base
		.split("/")
		.map((part) =>
			part.replace(REGEX_CHARS_RE, "\\$&").replace(WILDCARD_RE, "[^/]*")
		);
	if (stem) {
		const types = lower.startsWith("models/") ? "mdl" : "vmt|vtf";
		segments.push(`${segments.pop()}\\d*\\.(?:${types})`);
	}
	return segments;
}

export interface AssetSource {
	/** Files in packs the player already has, by lowercase path. */
	excluded: ReadonlySet<string>;
	lookup: ContentLookup;
	/** Reads a file by its path under the content root. */
	read: (source: string) => Promise<Uint8Array>;
	/** Files of the stock game, by lowercase path. */
	stock: ReadonlySet<string>;
}

export interface AssetProblem {
	/** The plugin, config, model or material that names the file. */
	from: string;
	path: string;
}

export interface ResolvedAssets {
	/** Names whose case differs from the file: `path` is named, `file` exists. */
	caseMismatches: (AssetProblem & { file: string })[];
	/** Files left out because a pack the player already has holds them. */
	excluded: string[];
	files: string[];
	missing: AssetProblem[];
	/** Number of referenced files that the stock game has. */
	stock: number;
	/** Models that could not be parsed (their materials are unknown). */
	unreadable: AssetProblem[];
}

interface Wanted extends AssetProblem {
	/** Nothing is missing when it does not exist (model companions). */
	optional?: boolean;
}

const byPath = (a: AssetProblem, b: AssetProblem) =>
	a.path < b.path ? -1 : Number(a.path > b.path);

/** One resolver run: a queue of wanted files and what became of them. */
class AssetWalk {
	private readonly caseMismatches = new Map<
		string,
		AssetProblem & { file: string }
	>();
	private readonly excluded = new Set<string>();
	private readonly files = new Set<string>();
	private readonly missing = new Map<string, AssetProblem>();
	private readonly queue: Wanted[] = [];
	private readonly seen = new Set<string>();
	private readonly source: AssetSource;
	private readonly stock = new Set<string>();
	private readonly unreadable: AssetProblem[] = [];

	constructor(source: AssetSource) {
		this.source = source;
	}

	async want(path: string, from: string): Promise<void> {
		if (!path.includes("*")) {
			this.queue.push({ from, path });
			return;
		}
		const { excluded, lookup, stock } = this.source;
		const segments = referenceSegments(path);
		const found = await lookup.match(
			segments.map((segment) => new RegExp(`^${segment}$`, "iu"))
		);
		const whole = new RegExp(`^${segments.join("/")}$`, "u");
		const known = new Set(found.map((name) => name.toLowerCase()));
		const others = [...stock, ...excluded].filter(
			(key) => whole.test(key) && !known.has(key)
		);
		for (const name of [...found, ...others]) {
			this.queue.push({ from, path: name });
		}
		if (found.length + others.length === 0) {
			this.addMissing(path, from);
		}
	}

	async run(): Promise<ResolvedAssets> {
		for (let item = this.queue.shift(); item; item = this.queue.shift()) {
			// biome-ignore lint/performance/noAwaitInLoops: sequential by design
			await this.take(item);
		}
		return {
			caseMismatches: [...this.caseMismatches.values()].sort(byPath),
			excluded: [...this.excluded].sort(),
			files: [...this.files].sort(),
			missing: [...this.missing.values()].sort(byPath),
			stock: this.stock.size,
			unreadable: this.unreadable.sort(byPath),
		};
	}

	private addMissing(path: string, from: string): void {
		const key = path.toLowerCase();
		if (!this.missing.has(key)) {
			this.missing.set(key, { from, path });
		}
	}

	private async exists(path: string): Promise<boolean> {
		const { excluded, lookup, stock } = this.source;
		const key = path.toLowerCase();
		return (
			stock.has(key) || excluded.has(key) || (await lookup.find(path)) !== null
		);
	}

	private async take({ from, optional, path }: Wanted): Promise<void> {
		const { excluded, lookup, stock } = this.source;
		const key = path.toLowerCase();
		if (stock.has(key)) {
			this.stock.add(key);
			return;
		}
		const file = await lookup.find(path);
		if (file && file.path !== path) {
			this.caseMismatches.set(path, { file: file.path, from, path });
		}
		if (this.seen.has(key)) {
			return;
		}
		this.seen.add(key);
		if (excluded.has(key)) {
			this.excluded.add(file?.path ?? path);
		} else if (file) {
			this.files.add(file.path);
		} else if (!optional) {
			this.addMissing(path, from);
		}
		// Also for an excluded model: the other pack may lack its textures.
		if (file) {
			await this.follow(file);
		}
	}

	private async follow({ path, source }: FoundFile): Promise<void> {
		if (MODEL_RE.test(path)) {
			await this.followModel(path, await this.source.read(source));
		} else if (VMT_RE.test(path)) {
			const text = Buffer.from(await this.source.read(source));
			this.wantAll(parseVmtReferences(text.toString("latin1")), path);
		} else if (PCF_RE.test(path)) {
			this.wantAll(parsePcfReferences(await this.source.read(source)), path);
		}
	}

	private wantAll(refs: readonly string[], from: string): void {
		for (const path of refs) {
			this.queue.push({ from, path });
		}
	}

	private async followModel(path: string, data: Uint8Array): Promise<void> {
		for (const extension of MODEL_COMPANIONS) {
			const companion = path.replace(MODEL_RE, extension);
			this.queue.push({ from: path, optional: true, path: companion });
		}
		let model: MdlReferences;
		try {
			model = parseMdlReferences(data);
		} catch (error) {
			const reason = error instanceof Error ? error.message : String(error);
			this.unreadable.push({ from: reason, path });
			return;
		}
		this.wantAll(model.includes, path);
		for (const candidates of model.textures) {
			// biome-ignore lint/performance/noAwaitInLoops: shares the folder cache
			const there = await Promise.all(candidates.map((c) => this.exists(c)));
			const first = candidates[Math.max(0, there.indexOf(true))];
			this.wantAll(first ? [first] : [], path);
		}
	}
}

/** The files `refs` (path or wildcard, and who names it) need. */
export async function resolveAssets(
	refs: ReadonlyMap<string, string>,
	source: AssetSource
): Promise<ResolvedAssets> {
	const walk = new AssetWalk(source);
	for (const [path, from] of refs) {
		// biome-ignore lint/performance/noAwaitInLoops: shares the folder cache
		await walk.want(path, from);
	}
	return walk.run();
}
