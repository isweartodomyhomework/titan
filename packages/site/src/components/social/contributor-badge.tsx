import {
	CONTRIBUTOR_NAME,
	CONTRIBUTOR_TONE,
	type ContributorRepo,
	contributorTooltip,
} from "@hype/contracts/linked-accounts";
import { cn } from "@hype/ui/lib/utils";
import { GitCommitHorizontalIcon } from "lucide-react";

/**
 * The Contributor badge: a player whose linked GitHub account has commits in
 * a public titantf repository (synced from GitHub every 6 hours). Drawn like
 * a title chip, in the same place after the name; the tooltip lists the
 * repositories. `label` is the roomy form; without it a phone shows the icon
 * alone, like a title chip in a name row. Renders nothing for anyone else.
 */
export function ContributorBadge({
	className,
	contributor,
	label = false,
}: {
	className?: string;
	contributor: { repos: ContributorRepo[] } | null | undefined;
	label?: boolean;
}) {
	if (!contributor || contributor.repos.length === 0) {
		return null;
	}
	const tooltip = contributorTooltip(contributor.repos);
	return (
		<span
			aria-label={tooltip}
			className={cn(
				"title-fill title-chip",
				// The title tone's fill (titles.css), as titleToneClass draws it.
				`title-tone--${CONTRIBUTOR_TONE}`,
				label ? "title-chip--label" : "title-chip--dot",
				className
			)}
			role="img"
			title={tooltip}
		>
			<GitCommitHorizontalIcon
				aria-hidden="true"
				className="title-chip__icon"
				strokeWidth={2.4}
			/>
			<span aria-hidden="true" className="title-chip__name">
				{CONTRIBUTOR_NAME}
			</span>
		</span>
	);
}
