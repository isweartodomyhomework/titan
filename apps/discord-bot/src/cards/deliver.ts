// Sends image cards. A command that has a card answers Discord at once with
// "thinking" (a deferred response), then the card is drawn and put into that
// reply through the interaction webhook, which needs no bot token: the
// interaction's own token (valid 15 minutes) is the credential.
//
// When drawing or uploading fails, the same reply goes out as the embed the
// command made, so the user always gets an answer. When too many cards are
// already on their way, the embed is sent straight away instead.
import {
	type InteractionHandler,
	type InteractionResponse,
	ResponseType,
	toWire,
} from "../interaction";
import type { Log } from "../server";
import {
	canDefer,
	type Deferrable,
	editReply,
	pendingJobs,
	type WebhookDeps,
} from "../webhook";
import type { CardRenderer } from "./render";

const MAX_PENDING = 20;

export interface CardDeliveryDeps extends WebhookDeps {
	log?: Log;
	maxPending?: number;
	renderer: CardRenderer;
}

export interface CardDelivery {
	/** Waits (at most 10 s) for cards still on their way. */
	drain: () => Promise<void>;
	/** The command handler, answering with cards where a command made one. */
	wrap: (inner: InteractionHandler) => InteractionHandler;
}

export function createCardDelivery(deps: CardDeliveryDeps): CardDelivery {
	const log: Log = deps.log ?? (() => undefined);
	const maxPending = deps.maxPending ?? MAX_PENDING;
	const jobs = pendingJobs();

	async function deliver(i: Deferrable, response: InteractionResponse) {
		const { data } = response;
		const command = i.data?.name ?? null;
		try {
			if (!response.card) {
				throw new Error("no card");
			}
			const card = await deps.renderer.render(response.card);
			const payload = {
				allowed_mentions: { parse: [] },
				attachments: [
					{ description: card.description, filename: card.filename, id: 0 },
				],
				components: data?.components ?? [],
				// Discord timestamps of the reply, which a picture cannot hold.
				content: data?.content ?? "",
				embeds: [],
			};
			await editReply(
				i,
				() => {
					const form = new FormData();
					form.append("payload_json", JSON.stringify(payload));
					form.append(
						"files[0]",
						new Blob([card.png], { type: "image/png" }),
						card.filename
					);
					return form;
				},
				deps
			);
			return;
		} catch (err) {
			log("warn", "card not sent, sending the embed", {
				command,
				error: err instanceof Error ? err.message : "error",
			});
		}
		try {
			const fallback = {
				allowed_mentions: { parse: [] },
				components: data?.components ?? [],
				content: data?.content ?? "",
				embeds: data?.embeds ?? [],
			};
			await editReply(i, () => fallback, deps);
		} catch (err) {
			log("error", "reply not sent", {
				command,
				error: err instanceof Error ? err.message : "error",
			});
		}
	}

	return {
		drain: jobs.drain,
		wrap: (inner) => async (i, onError) => {
			const response = await inner(i, onError);
			if (!(response.card && canDefer(i)) || jobs.size >= maxPending) {
				return toWire(response);
			}
			jobs.add(deliver(i, response));
			// "Thinking", private when the reply is: a private reply stays private.
			return {
				data: {
					allowed_mentions: { parse: [] },
					...(response.data?.flags ? { flags: response.data.flags } : {}),
				},
				type: ResponseType.DeferredChannelMessage,
			};
		},
	};
}
