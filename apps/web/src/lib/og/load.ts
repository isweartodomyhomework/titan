/**
 * The records the share cards show, read like the pages read them but
 * without a session: a card is the same for everyone (what a signed-out
 * visitor sees) and its reads are reused for an hour.
 * Null when the key is malformed or the API has no such public record.
 */
import type { ThreadDetail } from "@hype/contracts/forum";
import { type ItemHistory, parseSerial } from "@hype/contracts/item-history";

import type { ServerDetailResponse } from "@/components/servers/server-detail";
import { apiGetPublic } from "@/lib/api";

import {
	type ItemCardModel,
	itemCard,
	type ServerCardModel,
	serverCard,
	type ThreadCardModel,
	threadCard,
} from "./models";
import { OG_REVALIDATE } from "./theme";

const THREAD_ID_RE = /^(?:[a-f0-9]{24}|\d{1,10})$/i;
const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

const read = <T>(path: string): Promise<T | null> =>
	apiGetPublic<T>(path, {}, { revalidate: OG_REVALIDATE }).catch(() => null);

/** The segment as typed (`12045`, `12,045`, `%2312%2C045`), like the page. */
export async function loadItem(
	segment: string | undefined
): Promise<ItemCardModel | null> {
	let typed = segment ?? "";
	try {
		typed = decodeURIComponent(typed);
	} catch {
		// A broken escape cannot be a serial: parseSerial answers null.
	}
	const serial = parseSerial(typed);
	if (serial === null) {
		return null;
	}
	const history = await read<ItemHistory>(`/api/items/history/${serial}`);
	return history?.item ? itemCard(history) : null;
}

/** A live thread; a deleted one shares as the site. */
export async function loadThread(
	id: string | undefined
): Promise<ThreadCardModel | null> {
	if (!(id && THREAD_ID_RE.test(id))) {
		return null;
	}
	const detail = await read<ThreadDetail>(
		`/api/forum/threads/${encodeURIComponent(id)}`
	);
	return detail?.thread && detail.thread.deleted === 0
		? threadCard(detail)
		: null;
}

/** One server (`/servers/<id>`); the region lists share as the site. */
export async function loadServer(
	slug: string | undefined
): Promise<ServerCardModel | null> {
	if (!(slug && OBJECT_ID_RE.test(slug))) {
		return null;
	}
	const detail = await read<ServerDetailResponse>(`/api/servers/${slug}`);
	if (!detail?.server) {
		return null;
	}
	const map = detail.server.state?.map;
	const info = map
		? await read<{ thumbnailUrl?: string | null }>(
				`/api/servers/maps/info/${encodeURIComponent(map)}`
			)
		: null;
	return serverCard(detail, info?.thumbnailUrl || null);
}
