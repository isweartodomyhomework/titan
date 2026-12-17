"use client";

import {
	OptionSelect,
	type PickOptions,
} from "@hype/ui/components/option-select";
import type { PostAudience } from "./composer";
import type { ViewerGuild } from "./guild-feed";

const HELP: Record<PostAudience, string> = {
	guild: "Only members of your guild",
	"guild-public": "Shows on your guild's page and to everyone",
	public: "Everyone on Titan",
};

/**
 * Who reads a post written on the home feed (#741): everyone, or the
 * viewer's guild, for its members alone or for everyone. A menu on a
 * computer, a bottom drawer on a phone.
 */
export function AudiencePicker({
	guild,
	onChange,
	value,
}: {
	guild: ViewerGuild;
	onChange: (next: PostAudience) => void;
	value: PostAudience;
}) {
	const options: PickOptions<PostAudience> = [
		{ label: "Public", value: "public" },
		{
			label: `${guild.name} [${guild.tag}]`,
			options: [
				{ label: "Guild only", value: "guild" },
				{ label: "Guild, for everyone", value: "guild-public" },
			],
		},
	];
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2">
			<OptionSelect
				aria-label="Who can read it"
				className="h-8 w-auto min-w-36 rounded-full text-sm"
				onValueChange={onChange}
				options={options}
				value={value}
			/>
			<p
				aria-live="polite"
				className="text-muted-foreground text-xs"
				role="status"
			>
				{HELP[value]}
			</p>
		</div>
	);
}
