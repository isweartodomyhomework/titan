// The linked accounts a profile shows (GitHub login, Discord username) and the
// Contributor badge. Public: only handles the owner chose to show, never an
// account id or a token. The badge names the GitHub work, so it shows only
// while the GitHub link is shown.
import {
	type ContributorRepo,
	contributorTitleMode,
	LINKED_ACCOUNT_SHOWN_BY_DEFAULT,
} from "@hype/contracts/linked-accounts";
import { AccountModel, type mongoose } from "@hype/db";

export interface ProfileLinks {
	/** Shown only when the owner turned it on (off by default). */
	discord: { username: string } | null;
	/** Shown unless the owner turned it off. */
	github: { login: string; url: string } | null;
}

export interface ProfileLinksView {
	/**
	 * Has commits in a public titantf repository, shows the GitHub link and
	 * wears the title (services/github).
	 */
	contributor: { repos: ContributorRepo[] } | null;
	links: ProfileLinks;
}

const GITHUB_LOGIN_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

export async function profileLinksOf(
	userId: mongoose.Types.ObjectId
): Promise<ProfileLinksView> {
	const rows = await AccountModel.find({
		providerId: { $in: ["discord", "github"] },
		userId,
	})
		.select({
			contributions: 1,
			contributorTitle: 1,
			providerId: 1,
			showOnProfile: 1,
			username: 1,
		})
		.lean();
	const discord = rows.find((r) => r.providerId === "discord");
	const github = rows.find((r) => r.providerId === "github");
	const shown = (
		row: (typeof rows)[number] | undefined,
		provider: "discord" | "github"
	) =>
		Boolean(
			row?.username &&
				(row.showOnProfile ?? LINKED_ACCOUNT_SHOWN_BY_DEFAULT[provider])
		);
	// "Don't wear it" (Settings > Connections) takes the chip off the profile.
	const wears = contributorTitleMode(github?.contributorTitle) !== "off";
	const login = github?.username ?? "";
	const repos = (github?.contributions ?? []).map((r) => ({
		commits: r.commits,
		repo: r.repo,
	}));
	return {
		contributor:
			repos.length > 0 && wears && shown(github, "github") ? { repos } : null,
		links: {
			discord:
				discord?.username && shown(discord, "discord")
					? { username: discord.username }
					: null,
			github:
				shown(github, "github") && GITHUB_LOGIN_RE.test(login)
					? { login, url: `https://github.com/${login}` }
					: null,
		},
	};
}
