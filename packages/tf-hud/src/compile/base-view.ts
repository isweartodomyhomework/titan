// Read access to TF2's default HUD as the game sees it on Windows: each file
// with its conditions applied and its #base files merged in.

import type { HudBase } from "../base/base-dir";
import type { PanelRef } from "../catalogue/types";
import { normalisePath } from "../paths";
import { findPath, type KvPair } from "../vdf/model";
import { resolveFile } from "../vdf/resolve";

export class BaseView {
	readonly #base: HudBase;
	readonly #resolved = new Map<string, KvPair[]>();

	constructor(base: HudBase) {
		this.#base = base;
	}

	has(file: string): boolean {
		return this.#base.has(file);
	}

	/** Every file of the base, as game paths. */
	paths(): string[] {
		return this.#base.paths();
	}

	/** A default file exactly as TF2 ships it. */
	bytes(file: string): Uint8Array {
		const bytes = this.#base.bytes(file);
		if (!bytes) {
			throw new Error(`TF2's HUD has no ${file}`);
		}
		return bytes;
	}

	/** The raw text of a default file; throws when TF2 has no such file. */
	text(file: string): string {
		const text = this.#base.read(file);
		if (text === undefined) {
			throw new Error(`TF2's HUD has no ${file}`);
		}
		return text;
	}

	/** The root's pairs after conditions and #base merging. */
	resolved(file: string): KvPair[] {
		const key = normalisePath(file);
		let pairs = this.#resolved.get(key);
		if (!pairs) {
			({ pairs } = resolveFile(key, (path) => this.#base.read(path)));
			this.#resolved.set(key, pairs);
		}
		return pairs;
	}

	/** The keys of one panel, or undefined when the default lacks it. */
	panel(ref: PanelRef): KvPair[] | undefined {
		if (!this.has(ref.file)) {
			return;
		}
		return findPath(this.resolved(ref.file), ref.panel);
	}
}
