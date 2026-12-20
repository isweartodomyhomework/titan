import { cn } from "@hype/ui/lib/utils";

import { OpenSection } from "@/components/core/open-section";
import { TitanMark } from "@/components/site/logo";

import { JoinButton } from "./join-button";
import type { LandingViewer } from "./landing-reads";
import { DISPLAY, TextLink } from "./parts";

/**
 * The red band that ends the landing. A visitor is asked to join; a signed-in
 * player (the landing at /about) is told they are in and sent back to their
 * feed.
 */
export function LastCall({ viewer }: { viewer: LandingViewer | null }) {
	return (
		<section
			aria-labelledby="last-call-title"
			className="@2xl:px-5 px-3 pt-8 @2xl:pb-5 pb-3"
		>
			<div className="relative isolate overflow-hidden rounded-[28px] bg-[var(--tl-titan)] @2xl:px-10 px-5 @2xl:pt-14 pt-9 @2xl:pb-12 pb-8 text-[var(--tl-on-titan)]">
				<TitanMark className="pointer-events-none absolute -right-6 -bottom-24 -z-10 h-[30rem] rotate-12 text-white/45" />
				<h2
					className={cn(
						DISPLAY,
						"max-w-4xl text-[clamp(2.4rem,9.5cqw,6.5rem)] leading-[0.9]"
					)}
					id="last-call-title"
				>
					{viewer ? (
						<OpenSection fallback="You're in." href="/servers">
							You're in. Start playing today.
						</OpenSection>
					) : (
						<OpenSection fallback="Join Titan today." href="/servers">
							Join Titan and start playing today.
						</OpenSection>
					)}
				</h2>
				<div className="mt-8 flex flex-wrap items-center gap-3">
					<JoinButton to="feed" viewer={viewer} />
					<OpenSection href="/servers">
						<TextLink href="/servers">Browse servers</TextLink>
					</OpenSection>
				</div>
				<div aria-hidden="true" className="tl-stripe mt-10 h-2 rounded-full" />
			</div>
		</section>
	);
}
