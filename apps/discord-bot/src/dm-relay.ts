// Sends staff answers on tickets as DMs. A ticket opened with /bug or /ticket
// gets its answers back in Discord: the backend keeps them in a queue, and
// this part of the presence service (the only one that holds the Discord bot
// token) fetches the queue, sends each one and reports how it went.
//
//   BACKEND_URL          the website's origin, as for the command bot
//   BOT_API_TOKEN_FILE   file with the token of /api/discord/bot/*, or
//   BOT_API_TOKEN        the token itself (local runs). Not both.
//
// Off when neither is set. A wrong setting turns only this part off: the bot
// stays online. No text, user id or token is ever logged.
import { isSafeOrigin } from "./origin";

const DISCORD_API = "https://discord.com/api/v10";
/** How often the queue is read. */
export const RELAY_POLL_MS = 15_000;
const TIMEOUT_MS = 10_000;
const MIN_TOKEN = 32;
const SNOWFLAKE = /^\d{15,22}$/;
const RELAY_ID = /^[0-9a-f]{24}$/;
/** Discord's limit for one message. */
const MAX_TEXT = 2000;
/** A DM shows no preview card for the ticket's link. */
const SUPPRESS_EMBEDS = 4;
/** This many failures in a row end a round: Discord or the backend is down. */
const MAX_FAILURES = 3;
/** The player cannot be reached: DMs closed, bot blocked, account gone. */
const UNREACHABLE = new Set([400, 403, 404]);

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface RelayConfig {
	baseUrl: string;
	token: string;
}

/** The relay's settings, null when it is off, or why it cannot run. */
export function relayConfig(
	env: Record<string, string | undefined>,
	io: { readFile: (path: string) => string }
): { config: RelayConfig | null } | { problem: string } {
	const url = env.BACKEND_URL?.trim();
	const file = env.BOT_API_TOKEN_FILE?.trim();
	const direct = env.BOT_API_TOKEN?.trim();
	if (!(url || file || direct)) {
		return { config: null };
	}
	if (!(url && isSafeOrigin(url))) {
		return { problem: "BACKEND_URL must be an https origin." };
	}
	if (file && direct) {
		return { problem: "Set BOT_API_TOKEN or BOT_API_TOKEN_FILE, not both." };
	}
	let token = direct ?? "";
	if (file) {
		try {
			token = io.readFile(file).trim();
		} catch {
			return { problem: "BOT_API_TOKEN_FILE cannot be read." };
		}
	}
	return token.length < MIN_TOKEN
		? { problem: "BOT_API_TOKEN is missing or too short." }
		: { config: { baseUrl: new URL(url).origin, token } };
}

interface Relay {
	id: string;
	target: string;
	text: string;
}

const isRelay = (value: unknown): value is Relay => {
	const row = value as Partial<Record<keyof Relay, unknown>> | null;
	return (
		typeof row?.id === "string" &&
		RELAY_ID.test(row.id) &&
		typeof row.target === "string" &&
		SNOWFLAKE.test(row.target) &&
		typeof row.text === "string"
	);
};

export interface DmRelayDeps extends RelayConfig {
	apiBase?: string;
	/** The Discord bot token. */
	botToken: string;
	fetch?: FetchLike;
	log: (line: string) => void;
}

export interface DmRelay {
	/** Reads the queue once and sends what is in it. Never throws. */
	pass: () => Promise<void>;
	/** Reads the queue every RELAY_POLL_MS from now on. */
	start: () => void;
	stop: () => void;
}

export function createDmRelay(deps: DmRelayDeps): DmRelay {
	const apiBase = deps.apiBase ?? DISCORD_API;
	const fetchImpl: FetchLike = deps.fetch ?? fetch;
	let timer: ReturnType<typeof setTimeout> | null = null;
	let stopped = false;
	/** The last problem logged, so an outage is one line and not four a minute. */
	let problem = "";

	const post = (url: string, authorization: string, body: unknown) =>
		fetchImpl(url, {
			body: JSON.stringify(body),
			headers: {
				Authorization: authorization,
				"Content-Type": "application/json",
			},
			method: "POST",
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});

	async function backend(path: string, body: unknown): Promise<unknown> {
		const res = await post(
			`${deps.baseUrl}/api/discord/bot/relays${path}`,
			`Bearer ${deps.token}`,
			body
		);
		if (!res.ok) {
			await res.body?.cancel();
			throw new Error(`backend answered ${res.status}`);
		}
		return res.json();
	}

	/** Discord's answer, or null when the player cannot be reached. */
	async function discord(path: string, body: unknown): Promise<unknown> {
		const res = await post(`${apiBase}${path}`, `Bot ${deps.botToken}`, body);
		if (res.ok) {
			return res.json();
		}
		await res.body?.cancel();
		if (UNREACHABLE.has(res.status)) {
			return null;
		}
		throw new Error(`discord answered ${res.status}`);
	}

	/** True when the DM is out, false when it can never arrive. */
	async function send({ id, target, text }: Relay): Promise<boolean> {
		const channel = (await discord("/users/@me/channels", {
			recipient_id: target,
		})) as { id?: unknown } | null;
		if (!(typeof channel?.id === "string" && SNOWFLAKE.test(channel.id))) {
			return false;
		}
		const message = await discord(`/channels/${channel.id}/messages`, {
			allowed_mentions: { parse: [] },
			content: text.slice(0, MAX_TEXT),
			// The same nonce again within minutes is the same message: a lost
			// report cannot send a DM twice.
			enforce_nonce: true,
			flags: SUPPRESS_EMBEDS,
			nonce: id,
		});
		return message !== null;
	}

	/** One line per new problem. The message only: an error object can hold the token. */
	function failed(err: unknown) {
		const reason = err instanceof Error ? err.message : "error";
		if (reason !== problem) {
			problem = reason;
			deps.log(`presence: staff answers are waiting: ${reason}`);
		}
	}

	async function deliver(relay: Relay): Promise<boolean> {
		try {
			const sent = await send(relay);
			await backend(`/${relay.id}`, { sent });
			deps.log(
				sent
					? "presence: sent a staff answer as a DM"
					: "presence: a staff answer could not be delivered (DMs closed)"
			);
			return true;
		} catch (err) {
			// Not reported, so the backend hands it out again later.
			failed(err);
			return false;
		}
	}

	async function pass(): Promise<void> {
		let relays: Relay[];
		try {
			const answer = (await backend("/claim", {})) as { relays?: unknown };
			relays = Array.isArray(answer.relays)
				? answer.relays.filter(isRelay)
				: [];
		} catch (err) {
			failed(err);
			return;
		}
		let failures = 0;
		for (const relay of relays) {
			// One after the other, the way Discord wants DMs.
			// biome-ignore lint/performance/noAwaitInLoops: see above
			failures = (await deliver(relay)) ? 0 : failures + 1;
			if (failures >= MAX_FAILURES) {
				return;
			}
		}
		if (failures === 0) {
			problem = "";
		}
	}

	async function tick(): Promise<void> {
		await pass();
		if (!stopped) {
			timer = setTimeout(tick, RELAY_POLL_MS);
		}
	}

	return {
		pass,
		start() {
			timer = setTimeout(tick, RELAY_POLL_MS);
		},
		stop() {
			stopped = true;
			if (timer) {
				clearTimeout(timer);
			}
		},
	};
}
