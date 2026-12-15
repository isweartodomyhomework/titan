import { serveItemSound } from "../../serve";

/**
 * GET /item-sounds/<folder>/<name>.mp3: the real sound of a sound item, for
 * its preview player (see ../../serve.ts).
 */
export async function GET(
	_request: Request,
	{ params }: { params: Promise<{ folder: string; file: string }> }
) {
	const { folder, file } = await params;
	return serveItemSound(folder, file);
}
