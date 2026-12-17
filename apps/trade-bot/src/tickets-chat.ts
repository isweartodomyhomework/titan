// Tickets from Steam chat. A friend of the bot writes "!bug <text>" or
// "!ticket <text>"; the backend opens the ticket for the website account of
// that Steam account (POST /api/tradebot/chat/tickets), and what staff answer
// on the website comes back here as a chat message.
//
// Off unless STEAM_CHAT_TICKETS=on: until then the bot leaves its chat alone.
// It signs its requests with the token and key the bot already has. Trades are
// never touched: nothing here can accept, decline or send one, and a failure
// here only ever costs a chat message. What people write is never logged.
import type { Logger } from "pino";
import { z } from "zod";

import type { BotConfig } from "./config";
import { signedHeaders } from "./signing";
import type { SteamBot } from "./steam";

const PREFIX = "/api/tradebot/chat";
const TIMEOUT_MS = 15_000;
/** How often staff answers are fetched. */
const POLL_MS = 15_000;
/** One friend's commands closer together than this are ignored. */
const COOLDOWN_MS = 3000;
const MAX_TRACKED = 1000;
/** The backend takes this much of a ticket's text. */
const MAX_MESSAGE = 8000;
const COMMAND = /^\s*!(bug|ticket)(?:\s+([\s\S]*))?$/i;

const ticketAnswer = z.object({
	status: z.enum(["opened", "not_linked", "rate_limited"]),
	ticket: z.object({ number: z.number(), url: z.string() }).nullable(),
});
const relayList = z.object({
	relays: z.array(
		z.object({ id: z.string(), target: z.string(), text: z.string() })
	),
});
const relayReport = z.object({ recorded: z.boolean() });

type Kind = "bug" | "ticket";

const USAGE: Record<Kind, string> = {
	bug: "Write what went wrong after the command, for example: !bug The map did not load after the round ended.",
	ticket:
		"Write your question after the command, for example: !ticket My item is missing from my backpack.",
};

export interface TicketsChatDeps {
	config: Pick<BotConfig, "BACKEND_URL" | "BOT_API_TOKEN" | "BOT_HMAC_SECRET">;
	env?: Record<string, string | undefined>;
	fetch?: typeof fetch;
	logger: Logger;
	steam: Pick<
		SteamBot,
		"isStopped" | "onFriendMessage" | "sendFriendMessage" | "status"
	>;
}

/** The command in a chat message, or null when it is just chat. */
export function parseCommand(
	text: string
): { kind: Kind; message: string } | null {
	const found = COMMAND.exec(text);
	return found
		? {
				kind: found[1]?.toLowerCase() === "bug" ? "bug" : "ticket",
				message: (found[2] ?? "").trim().slice(0, MAX_MESSAGE),
			}
		: null;
}

export function startTicketsChat(deps: TicketsChatDeps): void {
	const { config, logger, steam } = deps;
	if ((deps.env ?? process.env).STEAM_CHAT_TICKETS?.trim() !== "on") {
		logger.info("tickets from Steam chat are off");
		return;
	}
	const { BACKEND_URL, BOT_API_TOKEN, BOT_HMAC_SECRET } = config;
	const doFetch = deps.fetch ?? fetch;
	const backend = new URL(BACKEND_URL);
	const lastCommand = new Map<string, number>();

	async function post<T>(
		path: string,
		payload: unknown,
		schema: z.ZodType<T>
	): Promise<T> {
		const url = new URL(`${PREFIX}${path}`, backend.origin);
		const body = JSON.stringify(payload);
		const res = await doFetch(url, {
			body,
			headers: {
				...signedHeaders({
					body,
					hmacSecret: BOT_HMAC_SECRET,
					method: "POST",
					now: Date.now(),
					path: url.pathname,
					token: BOT_API_TOKEN,
				}),
				accept: "application/json",
				"content-type": "application/json",
			},
			method: "POST",
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) {
			await res.body?.cancel();
			throw new Error(`backend answered ${res.status}`);
		}
		return schema.parse(await res.json());
	}

	/** True when this friend's last command is long enough ago; records this one. */
	function allow(steamId: string): boolean {
		const now = Date.now();
		const last = lastCommand.get(steamId);
		if (last !== undefined && now - last < COOLDOWN_MS) {
			return false;
		}
		lastCommand.delete(steamId);
		lastCommand.set(steamId, now);
		const oldest = lastCommand.keys().next().value;
		if (lastCommand.size > MAX_TRACKED && oldest !== undefined) {
			lastCommand.delete(oldest);
		}
		return true;
	}

	async function answer(
		steamId: string,
		{ kind, message }: { kind: Kind; message: string }
	): Promise<string> {
		if (!message) {
			return USAGE[kind];
		}
		const { status, ticket } = await post(
			"/tickets",
			{ kind, message, steamId },
			ticketAnswer
		);
		logger.info({ kind, status }, "ticket from Steam chat");
		if (status === "opened" && ticket) {
			return `Thanks! ${kind === "bug" ? "Bug report" : "Ticket"} #${ticket.number} is open. Staff answers arrive here in chat, and you can follow it at ${ticket.url}`;
		}
		return status === "rate_limited"
			? "You opened several tickets in a short time. Try again in ten minutes."
			: `Sign in with Steam at ${backend.origin} once, then send this again. Tickets need an account on the site.`;
	}

	steam.onFriendMessage(async (steamId, text) => {
		const command = parseCommand(text);
		if (!(command && allow(steamId))) {
			return;
		}
		let reply: string;
		try {
			reply = await answer(steamId, command);
		} catch (err) {
			logger.warn({ err }, "ticket from Steam chat failed");
			reply = `Something went wrong and nothing was sent. Try again in a minute, or open a ticket at ${backend.origin}/tickets`;
		}
		try {
			await steam.sendFriendMessage(steamId, reply);
		} catch (err) {
			logger.warn({ err }, "could not answer in Steam chat");
		}
	});

	/** Pass waiting staff answers on, then report each one. */
	async function passOn(): Promise<void> {
		const { relays } = await post("/relays/claim", {}, relayList);
		for (const { id, target, text } of relays) {
			try {
				// One after the other: Steam slows an account down that sends fast.
				// biome-ignore lint/performance/noAwaitInLoops: see above
				const sent = await steam.sendFriendMessage(target, text);
				await post(`/relays/${id}`, { sent }, relayReport);
			} catch (err) {
				// Not reported: the backend hands it out again in a minute.
				logger.warn({ err }, "staff answer not passed on");
			}
		}
	}

	async function poll(): Promise<void> {
		if (steam.isStopped()) {
			return;
		}
		if (steam.status.loggedOn) {
			await passOn().catch((err: unknown) => {
				logger.warn({ err }, "could not fetch staff answers");
			});
		}
		setTimeout(poll, POLL_MS).unref();
	}
	setTimeout(poll, POLL_MS).unref();
	logger.info("tickets from Steam chat are on");
}
