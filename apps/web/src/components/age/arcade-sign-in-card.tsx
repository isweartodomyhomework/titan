import {
	Card,
	CardContent,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";

import { SteamSignInButton } from "@/components/site/steam-sign-in-button";

/**
 * Signed out on the Arcade landing: the way to the 18+ question
 * (arcade-age-gate.tsx). Steam sign-in returns to /arcade, where the
 * question card (arcade-adult-card.tsx) then shows.
 */
export function ArcadeSignInCard() {
	return (
		<div className="flex justify-center py-6">
			<Card className="w-full max-w-lg">
				<CardHeader>
					<CardTitle>Sign in with Steam to confirm you're 18+</CardTitle>
				</CardHeader>
				<CardContent>
					<SteamSignInButton callbackURL="/arcade" size="default" />
				</CardContent>
			</Card>
		</div>
	);
}
