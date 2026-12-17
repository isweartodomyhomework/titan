// What /challenge shows: this week's community challenge, how far everyone
// got, its top contributors and the asker's own part. Behind the same
// `challenges` flag as the website's community challenge: switched off, the
// bot says no challenge runs.
import { communityPartOf, currentCommunityWeek } from "../challenges/community";
import { isFlagEnabled } from "../core/flags";
import { findAsker } from "./asker";
import type { ChallengeView } from "./progress-schemas";

const TOP = 5;

const NONE: ChallengeView = { top: [], week: null, you: null };

export async function challengeView(
	discordId: string | undefined
): Promise<ChallengeView> {
	if (!(await isFlagEnabled("challenges"))) {
		return NONE;
	}
	const [week, asker] = await Promise.all([
		currentCommunityWeek(),
		findAsker(discordId),
	]);
	if (!week) {
		return NONE;
	}
	const part = asker ? await communityPartOf(week.id, asker.steamId) : null;
	return {
		// Places count every contributor, also one whose account is gone.
		top: week.topContributors
			.slice(0, TOP)
			.flatMap((t, i) =>
				t.user ? [{ name: t.user.name, points: t.points, rank: i + 1 }] : []
			),
		week: {
			completedAt: week.completedAt,
			endsAt: week.expiresAt,
			goal: week.goal,
			name: week.challengeName,
			number: week.week,
			participants: week.participants,
			progress: week.progress,
			status: week.status,
		},
		you:
			asker && part
				? { points: part.points, private: asker.private, rank: part.rank }
				: null,
	};
}
