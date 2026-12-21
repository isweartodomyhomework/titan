"use client";

import type { CursorPage } from "@hype/contracts/pagination";
import {
	Empty,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from "@hype/ui/components/empty";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
	InfiniteEnd,
	nextPageParam,
	uniqueItems,
} from "@/components/site/infinite-list";
import { QueryView } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { SAMPLE_PROFILE_SESSIONS } from "@/components/social/social-samples";
import type { ProfileSession } from "@/components/social/types";
import { api } from "@/lib/api-client";

/** "1h 05m" / "12m" / "40s". */
export function formatSessionLength(seconds: number): string {
	const h = Math.floor(seconds / 3600);
	const m = Math.floor((seconds % 3600) / 60);
	if (h > 0) {
		return `${h}h ${String(m).padStart(2, "0")}m`;
	}
	return m > 0 ? `${m}m` : `${Math.max(0, Math.floor(seconds))}s`;
}

/** profiles.php Sessions tab: recent game sessions (disconnects), newest first. */
export function ProfileSessions({ steamId }: { steamId: string }) {
	const sessions = useInfiniteQuery({
		getNextPageParam: nextPageParam,
		initialPageParam: undefined as string | undefined,
		queryFn: ({ pageParam }) =>
			api.get<CursorPage<ProfileSession>>(
				`/api/social/profiles/${steamId}/sessions`,
				{ cursor: pageParam, limit: 50 }
			),
		queryKey: ["social", "profile-sessions", steamId],
	});
	const items = uniqueItems(sessions.data?.pages, (s) => s.id);
	return (
		<QueryView
			data={sessions.data ? items : undefined}
			empty={
				<Empty className="border border-dashed">
					<EmptyHeader>
						<EmptyTitle>No sessions yet</EmptyTitle>
						<EmptyDescription>
							Sessions appear here after playing on our servers.
						</EmptyDescription>
					</EmptyHeader>
				</Empty>
			}
			error={sessions.error}
			errorTitle="Couldn't load sessions"
			isEmpty={(rows) => rows.length === 0}
			label="Loading sessions"
			loading={sessions.isPending}
			onRetry={() => sessions.refetch()}
			sample={SAMPLE_PROFILE_SESSIONS}
		>
			{(rows) => (
				<div className="space-y-3">
					<Table>
						<TableHeader>
							<TableRow>
								<TableHead>Server</TableHead>
								<TableHead>Map</TableHead>
								<TableHead className="text-right">Length</TableHead>
								<TableHead className="hidden sm:table-cell">Reason</TableHead>
								<TableHead className="text-right">Ended</TableHead>
							</TableRow>
						</TableHeader>
						<TableBody>
							{rows.map((s) => (
								<TableRow key={s.id}>
									<TableCell className="max-w-48 truncate">
										{s.server}
									</TableCell>
									<TableCell className="font-mono text-xs">
										{s.map || "—"}
									</TableCell>
									<TableCell className="text-right font-mono tabular-nums">
										{formatSessionLength(s.seconds)}
									</TableCell>
									<TableCell className="hidden max-w-48 truncate text-muted-foreground sm:table-cell">
										{s.reason || "—"}
									</TableCell>
									<TableCell className="text-right text-muted-foreground text-xs">
										<RelativeTime date={s.endedAt} />
									</TableCell>
								</TableRow>
							))}
						</TableBody>
					</Table>
					<InfiniteEnd count={rows.length} noun="sessions" query={sessions} />
				</div>
			)}
		</QueryView>
	);
}
