// The ticket part of the bot's backend API (POST /api/discord/bot/tickets).
import { z } from "zod";

import type { Call } from "../backend-game";

export const TICKET_KINDS = ["bug", "ticket"] as const;
export type TicketKind = (typeof TICKET_KINDS)[number];

/** A file as Discord describes it; the backend fetches it from `url`. */
export interface TicketFile {
	name: string;
	size: number;
	url: string;
}

export interface TicketInput {
	/** A bug report only: steps or links. */
	details?: string;
	files: TicketFile[];
	kind: TicketKind;
	message: string;
	/** A ticket only. */
	subject?: string;
}

const answerSchema = z.object({
	/** Files that were left out, and why. */
	skipped: z.array(
		z.object({
			name: z.string(),
			reason: z.enum(["download", "size", "type"]),
		})
	),
	status: z.enum(["opened", "not_linked", "rate_limited"]),
	ticket: z.object({ number: z.number(), url: z.url() }).nullable(),
});
export type TicketAnswer = z.infer<typeof answerSchema>;

export interface TicketBackend {
	/** Open a ticket for the website account linked to this Discord account. */
	openTicket: (discordId: string, input: TicketInput) => Promise<TicketAnswer>;
}

export const ticketBackend = (call: Call): TicketBackend => ({
	openTicket: (discordId, input) =>
		call("POST", "/tickets", answerSchema, { body: input, discordId }),
});
