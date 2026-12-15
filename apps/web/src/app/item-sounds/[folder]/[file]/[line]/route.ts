import { serveItemSound } from "../../../serve";

/**
 * GET /item-sounds/<folder>/<pack>/<line file>: one line of a voice pack,
 * for the preview player. Here the `file` segment is the pack's folder. Only
 * files listed in lib/item-sound-packs.ts are served (see ../../../serve.ts).
 */
export async function GET(
	_request: Request,
	{
		params,
	}: { params: Promise<{ folder: string; file: string; line: string }> }
) {
	const { folder, file, line } = await params;
	return serveItemSound(folder, `${file}/${line}`);
}
