// Seasonal particles falling in the title bar (Backstage's title bar
// snowfall): snow at Christmas, emoji on other holidays (lib/season.ts). One
// strip along the top of the window, over the sidebar's top and the caption
// in every caption mode, under menus and dialogs. It takes no clicks, so
// dragging the window, double-click to maximise and the window buttons work
// through it.
import { type CSSProperties, useMemo } from "react";

import { useActivity } from "../lib/activity";
import { makeParticles, type Season } from "../lib/season";
import { useSeasonalEffects } from "../lib/season-effects";

import "./season-particles.css";

const COUNT = 40;

function Fall({ season }: { season: Season }) {
	const particles = useMemo(() => makeParticles(season, COUNT), [season]);
	return (
		<div
			aria-hidden="true"
			className="ln-season"
			data-season={season.id}
			data-testid="season-particles"
		>
			{particles.map((p, i) => {
				const style = {
					"--drift": `${p.drift}px`,
					animationDelay: `${p.delay}s`,
					animationDuration: `${p.duration}s`,
					left: `${p.left}%`,
					opacity: p.opacity,
				} as CSSProperties;
				return p.glyph ? (
					<span
						className="ln-season-emoji"
						// biome-ignore lint/suspicious/noArrayIndexKey: a fixed set, made once per season
						key={i}
						style={{ ...style, fontSize: p.size }}
					>
						{p.glyph}
					</span>
				) : (
					<span
						className="ln-season-flake"
						// biome-ignore lint/suspicious/noArrayIndexKey: a fixed set, made once per season
						key={i}
						style={{ ...style, height: p.size, width: p.size }}
					/>
				);
			})}
		</div>
	);
}

/**
 * Mount once, next to the app: shows the season of the day or a Preview.
 * Gone while nobody looks (hidden, or out of focus behind a running TF2,
 * #1101): 40 moving layers are drawn every frame of the screen's rate.
 */
export function SeasonParticles() {
	const { shown } = useSeasonalEffects();
	const activity = useActivity();
	return shown && activity === "active" ? (
		<Fall key={shown.id} season={shown} />
	) : null;
}
