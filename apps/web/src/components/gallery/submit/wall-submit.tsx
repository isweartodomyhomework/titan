"use client";

import { GALLERY_SUBMISSION_LIMITS } from "@hype/contracts/gallery-submissions";
import { Button } from "@hype/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { ImageUpIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { Suspense, useState } from "react";

import { useMe } from "@/hooks/use-me";

import { type ScreenshotLimits, submissionsStatusQuery } from "./submissions";
import { MINE_HASH, SUBMIT_HASH, usePageHash } from "./use-page-hash";
import { useScreenshotDraft } from "./use-screenshot-draft";

/* Most visitors only look at the wall: the forms load when one opens. */
const SubmitDialog = dynamic(
	() => import("./submit-dialog").then((m) => m.SubmitDialog),
	{ ssr: false }
);
const MySubmissionsDialog = dynamic(
	() => import("./my-submissions-dialog").then((m) => m.MySubmissionsDialog),
	{ ssr: false }
);

/** True from the first time `on` is, so a closed panel can slide away. */
function useOnce(on: boolean): boolean {
	const [seen, setSeen] = useState(on);
	if (on && !seen) {
		setSeen(true);
	}
	return on || seen;
}

function Panels({ limits }: { limits: ScreenshotLimits | null }) {
	const { close, hash, open } = usePageHash();
	const { data: me } = useMe();
	const canSubmit = limits !== null;
	// Closed: no form opens, the draft only waits with the contract's limits.
	const rules = limits ?? GALLERY_SUBMISSION_LIMITS;
	const form = useScreenshotDraft(rules);
	const submitting = canSubmit && hash === SUBMIT_HASH;
	const listing = hash === MINE_HASH && (canSubmit || !!me);
	const submitSeen = useOnce(submitting);
	const listSeen = useOnce(listing);
	return (
		<>
			{canSubmit ? (
				<div className="flex flex-wrap gap-2 pt-2">
					<Button onClick={() => open(SUBMIT_HASH)} type="button">
						<ImageUpIcon aria-hidden />
						Send a screenshot
					</Button>
					{me ? (
						<Button
							onClick={() => open(MINE_HASH)}
							type="button"
							variant="secondary"
						>
							My submissions
						</Button>
					) : null}
				</div>
			) : null}
			{submitSeen ? (
				<SubmitDialog
					form={form}
					limits={rules}
					onClose={close}
					onSent={() => open(MINE_HASH)}
					open={submitting}
				/>
			) : null}
			{listSeen ? (
				<MySubmissionsDialog
					onClose={close}
					onSubmit={canSubmit ? () => open(SUBMIT_HASH) : undefined}
					open={listing}
				/>
			) : null}
		</>
	);
}

/**
 * How players get a picture on the wall. While the server takes screenshots
 * (`GET /status`): the form and the player's own list. While it is closed,
 * or until it has answered, the old way: a link to our Discord. Only a
 * notification about an earlier screenshot still opens the list then.
 */
export function WallSubmit({ discordHref }: { discordHref: string }) {
	const { data: status } = useQuery(submissionsStatusQuery);
	const limits = status?.open ? status.limits : null;
	return (
		<>
			{limits ? null : (
				<p>
					Want yours on the wall?{" "}
					<a
						className="font-medium text-brand-text underline-offset-4 hover:underline"
						href={discordHref}
						rel="noopener"
						target="_blank"
					>
						Send it in on Discord.
					</a>
				</p>
			)}
			<Suspense fallback={null}>
				<Panels limits={limits} />
			</Suspense>
		</>
	);
}
