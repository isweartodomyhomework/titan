// /events: the events running now and the next ones in the coming two weeks,
// from the events page of the website.
import type { EventsView } from "../backend-world";
import type { PanelRow } from "../cards/panel";
import type { Command, CommandContext } from "../context";
import { cleanText, num, utcTime } from "../text";
import { panelReply } from "./panel-reply";

type Event = EventsView["events"][number];

function when(e: Event): string {
	if (e.live) {
		return e.endAt ? `Live until ${utcTime(e.endAt, e.allDay)}` : "Live now";
	}
	return `Starts ${utcTime(e.startAt, e.allDay)}`;
}

const row = (e: Event): PanelRow => ({
	note: when(e),
	text: e.title,
	values: [`${num(e.going)} going`],
});

export const eventsCommand =
	(ctx: CommandContext): Command =>
	async () => {
		const { events } = await ctx.backend.events();
		const live = events.filter((e) => e.live).length;
		return panelReply(ctx, {
			blocks: [
				events.length
					? { rows: events.map(row), type: "rows" }
					: {
							text: "No events in the next two weeks. Plan one on the website.",
							type: "text",
						},
			],
			buttons: [
				["Events", "/events"],
				...events
					.slice(0, 2)
					.map((e): [string, string] => [
						cleanText(e.title, 40),
						`/events/${encodeURIComponent(e.id)}`,
					]),
			],
			name: "events",
			right: live ? `${num(live)} live` : null,
			title: "Events",
		});
	};
