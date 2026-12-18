// Source A2S query client over UDP (A2S_INFO, A2S_PLAYER, A2S_RULES), the
// replacement for xPaw SourceQuery used by legacy load_servers_old.php and
// the liveness source of the live server status (./live-state/poller.ts).
// Read-only: it only sends the three public query packets.
import { createSocket } from "node:dgram";
import { lookup } from "node:dns/promises";

import {
	type A2SInfo,
	type A2SPlayer,
	challengeOf,
	infoRequest,
	parseInfo,
	parsePlayers,
	parseRules,
	playersRequest,
	ReplyAssembler,
	rulesRequest,
} from "./a2s-parse";
import { splitAddress } from "./format";

export type { A2SInfo, A2SPlayer } from "./a2s-parse";

/** Default wait for one reply (legacy SourceQuery used 1 s). */
export const A2S_TIMEOUT_MS = 1000;

/**
 * One request/response exchange on a fresh socket. Resolves with the reply
 * payload (after the header, split packets reassembled) and the round trip.
 */
function exchange(
	host: string,
	port: number,
	request: Buffer,
	timeoutMs: number
): Promise<{ payload: Buffer; rttMs: number }> {
	return new Promise((resolve, reject) => {
		const socket = createSocket("udp4");
		const assembler = new ReplyAssembler();
		const started = performance.now();
		let settled = false;
		const done = (error: Error | null, payload?: Buffer) => {
			if (settled) {
				return;
			}
			settled = true;
			clearTimeout(timer);
			socket.close();
			if (error || !payload) {
				reject(error ?? new Error("A2S empty reply"));
				return;
			}
			resolve({ payload, rttMs: Math.round(performance.now() - started) });
		};
		const timer = setTimeout(() => done(new Error("A2S timeout")), timeoutMs);
		socket.on("error", (error) => done(error));
		socket.on("message", (msg, rinfo) => {
			if (rinfo.address !== host || rinfo.port !== port) {
				return; // only the queried server may answer
			}
			try {
				const payload = assembler.push(msg);
				if (payload) {
					done(null, payload);
				}
			} catch (error) {
				done(error as Error);
			}
		});
		socket.send(request, port, host, (error) => {
			if (error) {
				done(error);
			}
		});
	});
}

/**
 * Send `build()`, and once more with the challenge when the server answers
 * S2C_CHALLENGE (A2S_INFO since the 2020 engine update, A2S_PLAYER and
 * A2S_RULES always). `rttMs` is the first round trip (a clean network RTT).
 */
async function withChallenge(
	host: string,
	port: number,
	build: (challenge?: Buffer) => Buffer,
	timeoutMs: number
): Promise<{ payload: Buffer; rttMs: number }> {
	const first = await exchange(host, port, build(), timeoutMs);
	const challenge = challengeOf(first.payload);
	if (!challenge) {
		return first;
	}
	const second = await exchange(host, port, build(challenge), timeoutMs);
	return { payload: second.payload, rttMs: first.rttMs };
}

const resolveHost = async (host: string) =>
	(await lookup(host, { family: 4 })).address;

export type A2SStatus =
	| {
			info: A2SInfo;
			/**
			 * The `sm_nextmap` rule when `rules` was asked: a map name, or null
			 * when the server does not know yet. Undefined when not asked or
			 * when only A2S_RULES failed.
			 */
			nextMap?: string | null;
			ok: true;
			/** Null when not asked for, or when only A2S_PLAYER failed. */
			players: A2SPlayer[] | null;
			rttMs: number;
	  }
	| { error: string; ok: false };

/** A map name in `sm_nextmap` (workshop maps have a path); not "Pending Vote". */
const NEXT_MAP_RE = /^[A-Za-z0-9_][A-Za-z0-9_./-]{0,95}$/;

/** The next map of A2S_RULES; null when unset or not a map name. */
export function nextMapOf(
	rules: Readonly<Record<string, string | undefined>>
): string | null {
	const value = (rules.sm_nextmap ?? "").trim();
	return NEXT_MAP_RE.test(value) && !value.includes("..") ? value : null;
}

/** A2S_RULES (often a split reply) read for the next map; undefined on failure. */
async function readNextMap(
	ip: string,
	port: number,
	timeoutMs: number
): Promise<string | null | undefined> {
	try {
		const reply = await withChallenge(ip, port, rulesRequest, timeoutMs);
		return nextMapOf(parseRules(reply.payload));
	} catch {
		return undefined;
	}
}

/**
 * A2S_INFO (plus A2S_PLAYER when `players`, A2S_RULES when `rules`) of one
 * "host:port". Never throws: an unreachable server is `{ ok: false, error }`.
 */
export async function queryStatus(
	address: string,
	options: { players?: boolean; rules?: boolean; timeoutMs?: number } = {}
): Promise<A2SStatus> {
	const timeoutMs = options.timeoutMs ?? A2S_TIMEOUT_MS;
	try {
		const { host, port } = splitAddress(address);
		const ip = await resolveHost(host);
		const reply = await withChallenge(ip, port, infoRequest, timeoutMs);
		const info = parseInfo(reply.payload);
		const [players, nextMap] = await Promise.all([
			options.players
				? withChallenge(ip, port, playersRequest, timeoutMs).then(
						(list) => parsePlayers(list.payload),
						() => null
					)
				: null,
			options.rules ? readNextMap(ip, port, timeoutMs) : undefined,
		]);
		return {
			info,
			ok: true,
			players,
			rttMs: reply.rttMs,
			...(nextMap === undefined ? {} : { nextMap }),
		};
	} catch (error) {
		return {
			error: (error instanceof Error ? error.message : String(error)).slice(
				0,
				200
			),
			ok: false,
		};
	}
}
