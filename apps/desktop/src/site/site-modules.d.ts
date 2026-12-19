// The parts of packages/site the launcher imports (`@hype/site/`, see
// vite.config.ts), as the launcher's type check sees them: it checks the
// launcher's files, and the website's are checked with the website (`@/`
// means its own folders there). answer.test.ts holds these to the real ones.

declare module "@hype/site/components/social/feed" {
	import type { ComponentType } from "react";

	export const ActivityFeed: ComponentType<{
		author?: string;
		initialScope?: string;
		showComposer?: boolean;
		showScope?: boolean;
	}>;
}

declare module "@hype/site/components/social/role-mark" {
	import type { RoleMarkKind } from "@hype/contracts/role-marks";
	import type { ComponentType } from "react";

	export const RoleMark: ComponentType<{
		className?: string;
		kind: RoleMarkKind;
		label?: string;
	}>;
}

declare module "@hype/site/lib/platform" {
	export type SiteFetch = (
		path: string,
		init?: RequestInit
	) => Promise<Response>;

	export interface Platform {
		failedPicture: "hide" | "retry";
		fetch: SiteFetch;
		openVideo: ((url: string) => void) | null;
		origin: () => string;
		pushUrl: (href: string) => void;
		signIn: (url: string) => void;
	}

	export function platform(): Platform;
	export function setPlatform(next: Platform): void;
	export const siteFetch: SiteFetch;
}
