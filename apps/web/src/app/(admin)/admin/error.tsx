"use client";

import { Button } from "@hype/ui/components/button";
import { useEffect } from "react";

import { ApiDownScreen } from "@/components/core/api-down-screen";
import { StatusScreen } from "@/components/core/status-screen";
import { isApiDownError } from "@/lib/api-down";
import { isStaleBuildError, reloadForNewBuild } from "@/lib/stale-build";
import { useBoundaryRetry } from "@/lib/use-boundary-retry";

export default function AdminError({
	error,
	reset,
	retry,
}: {
	error: Error & { digest?: string };
	reset: () => void;
	retry?: () => void;
}) {
	const boundaryRetry = useBoundaryRetry(reset, retry);
	// An old build's missing code file (lib/stale-build.ts): reload once.
	const tryAgain = isStaleBuildError(error)
		? () => window.location.reload()
		: boundaryRetry;
	useEffect(() => {
		console.error(error);
		reloadForNewBuild(error);
	}, [error]);
	if (isApiDownError(error)) {
		return <ApiDownScreen errorBoundary="admin" />;
	}
	return (
		<StatusScreen
			code={500}
			description={
				error.digest
					? `This admin page failed to load. (ref ${error.digest})`
					: "This admin page failed to load."
			}
			errorBoundary="admin"
			title="Something went wrong"
		>
			<Button onClick={tryAgain} size="sm" variant="outline">
				Try again
			</Button>
		</StatusScreen>
	);
}
