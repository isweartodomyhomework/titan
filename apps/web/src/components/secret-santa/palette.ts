import type { CSSProperties } from "react";
import { XMAS } from "@/components/xmas/shared/season";

/**
 * The night, the green and the red come from the palette the Christmas pages
 * share (components/xmas/shared), so /advent and Secret Santa are one season.
 * Paper, twine and wax shades are Secret Santa's own (secret-santa.css).
 */
export const SANTA_PALETTE = {
	"--sd-night": XMAS.sky,
	"--sd-night-deep": XMAS.ink,
	"--sd-on-night": XMAS.snow,
	"--sd-on-night-soft": XMAS.snowShade,
	"--sd-pine": XMAS.green,
	"--sd-wax": XMAS.red,
} as CSSProperties;
