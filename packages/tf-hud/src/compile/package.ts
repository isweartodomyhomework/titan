// The download: a zip whose single top folder goes straight into tf/custom.

import { writeZip } from "../zip/zip";
import type { CompiledHud } from "./compile";

export function packHud(hud: CompiledHud): Uint8Array<ArrayBuffer> {
	return writeZip(
		[...hud.files].map(([path, data]) => ({
			data,
			path: `${hud.folder}/${path}`,
		}))
	);
}
