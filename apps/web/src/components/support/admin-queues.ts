// The Support / Maps switch of the staff ticket list (#857). The header
// counts the queue the list shows, so "N open" is what the Open tab lists.
import type { TicketFacet, TicketQueue } from "@hype/contracts/support-queues";
import { TICKET_QUEUES } from "@hype/contracts/support-queues";

/** `?queue=` to a queue; anything else is Support, the server's default. */
export function queueParam(value: string | undefined): TicketQueue {
	return TICKET_QUEUES.find((queue) => queue === value) ?? "support";
}

/** Open (not closed) tickets of one queue, from the list's `queues`. */
export function openIn(queues: TicketFacet[], queue: TicketQueue): number {
	return queues.find((facet) => facet.key === queue)?.count ?? 0;
}
