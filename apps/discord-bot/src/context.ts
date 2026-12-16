// What every command needs: the backend, the website's address and the replies
// several commands share.
import type { Backend } from "./backend";
import {
	type Interaction,
	type InteractionResponse,
	linkButton,
	reply,
} from "./interaction";

export interface CommandDeps {
	backend: Backend;
	/** Embed colour as a number (0xRRGGBB). */
	color: number;
	/** The clock, for "16 days left". Default: the real one. */
	now?: () => number;
	siteName: string;
	/** Public website origin, no trailing slash. */
	siteUrl: string;
}

export interface CommandContext {
	backend: Backend;
	color: number;
	howToLink: string;
	/** A private reply: the caller has no linked account, and how to link one. */
	notLinked: (lead: string) => InteractionResponse;
	now: () => number;
	settingsUrl: string;
	/** A page of the website. */
	site: (path: string) => string;
	/** The website as the cards show it, e.g. titan.tf. */
	siteHost: string;
	siteName: string;
}

export type Command = (i: Interaction) => Promise<InteractionResponse>;

export function commandContext(deps: CommandDeps): CommandContext {
	const { backend, color, siteName, siteUrl } = deps;
	const site = (path: string) => `${siteUrl}${path}`;
	const settingsUrl = site("/settings/connections");
	const howToLink = `sign in to ${siteName} with Steam, open Settings > Connections and press Connect next to Discord.`;
	return {
		backend,
		color,
		howToLink,
		notLinked: (lead) =>
			reply(
				{
					components: [linkButton("Link my accounts", settingsUrl)],
					content: `${lead} To link it, ${howToLink}`,
				},
				true
			),
		now: deps.now ?? Date.now,
		settingsUrl,
		site,
		siteHost: new URL(siteUrl).host,
		siteName,
	};
}
