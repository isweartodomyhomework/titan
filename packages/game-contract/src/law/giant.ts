// Giant robots by flag, not by name (titantf/titan#812). Legacy rules found
// giants with "name contains Giant / Super / Major / Colonel / Titan"; custom
// popfiles name their giants anything, so those rules missed them. A target
// whose name rules are only such words means "a giant": `target.giant`, which
// the plugin checks with TF2's miniboss flag or the robot's size
// (include/titan/giant.inc).
import type { LawFilter, LawTargetFilter, NameRule } from "./filter-schema";

/** The words legacy rules looked for in a giant robot's name. */
export const GIANT_NAME_WORDS: readonly string[] = [
	"giant",
	"super",
	"major",
	"colonel",
	"titan",
];

/** Rules that only say "the name contains a giant word" (any case). */
export function isGiantNameRules(rules: readonly NameRule[]): boolean {
	return (
		rules.length > 0 &&
		rules.every(
			(r) =>
				r.match === "contains" &&
				GIANT_NAME_WORDS.includes(r.value.trim().toLowerCase())
		)
	);
}

/** `target` with giant-word name rules as `giant: true`; other targets as they are. */
export function giantTargetByFlag(target: LawTargetFilter): LawTargetFilter {
	const rules = target.names ?? (target.name ? [target.name] : []);
	if (!isGiantNameRules(rules)) {
		return target;
	}
	const { name: _name, names: _names, ...rest } = target;
	return { ...rest, giant: true };
}

/** `filter` with its target's giant-word name rules as `giant: true`. */
export function giantFilterByFlag(filter: LawFilter): LawFilter {
	if (!filter.target) {
		return filter;
	}
	const target = giantTargetByFlag(filter.target);
	return target === filter.target ? filter : { ...filter, target };
}
