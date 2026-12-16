import { Button } from "@hype/ui/components/button";
import { cn } from "cn";
import {
	ExternalLinkIcon,
	PauseIcon,
	PlayIcon,
	SettingsIcon,
	UsersIcon,
} from "lucide-react";
import { useEffect, useState } from "react";

import { useFavorites } from "../lib/favorites";
import { bestServer, startScene } from "../lib/home";
import { SCENES } from "../lib/home-assets";
import { useCommand, useGame, useServers } from "../lib/queries";
import { connectTarget, serverName } from "../lib/servers";
import type { Server } from "../lib/types";

/** How long each picture stays before the next fades in. */
const SCENE_MS = 9000;

const reducedMotion = () =>
	window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * The header art: the website's community pictures, one at a time, a new
 * one fading in every few seconds. The pause button stops them; with
 * reduced motion they don't move at all.
 */
function useScene() {
	const [index, setIndex] = useState(() =>
		startScene(new Date(), SCENES.length)
	);
	const [paused, setPaused] = useState(reducedMotion);
	useEffect(() => {
		if (paused || SCENES.length < 2) {
			return;
		}
		const timer = setInterval(
			() => setIndex((i) => (i + 1) % SCENES.length),
			SCENE_MS
		);
		return () => clearInterval(timer);
	}, [paused]);
	return { index, paused, setPaused };
}

function bestLine(best: Server | null, loaded: boolean): string {
	if (best?.state) {
		const map = best.state.mapName || best.state.map;
		return `${serverName(best)} is the busiest server with a free seat: ${best.state.players}/${best.state.slots} on ${map}.`;
	}
	return loaded
		? "No Titan server has a free seat right now."
		: "Looking for the busiest server…";
}

const ON_ART =
	"h-10 rounded-full border-2 border-white bg-transparent px-5 text-white hover:bg-white/10 hover:text-white";

/** Home's header: TF2's state, Launch TF2, Join best server, over the art. */
export function HomeHero({ onGo }: { onGo: (page: string) => void }) {
	const game = useGame();
	const servers = useServers();
	const { favorites } = useFavorites();
	const launch = useCommand("launch_tf2");
	const connect = useCommand("connect_server");
	const openSite = useCommand("open_site");
	const scene = useScene();
	const install = game.data?.install;
	const best = bestServer(servers.data ?? [], favorites);
	const current = SCENES[scene.index];

	let headline = "Looking for TF2";
	if (install) {
		headline = "Ready to play";
	} else if (game.data) {
		headline = "TF2 not found";
	}

	return (
		<section className="relative isolate overflow-hidden rounded-3xl bg-black text-white">
			{SCENES.map((art, i) => (
				// biome-ignore lint/performance/noImgElement: a Vite app, no next/image; bundled art
				<img
					alt={i === scene.index ? art.alt : ""}
					aria-hidden={i === scene.index ? undefined : true}
					className={cn(
						"pointer-events-none absolute inset-0 -z-20 size-full object-cover transition-opacity duration-1000",
						i === scene.index ? "opacity-100" : "opacity-0"
					)}
					height={540}
					key={art.src}
					src={art.src}
					width={960}
				/>
			))}
			<div
				aria-hidden="true"
				className="absolute inset-0 -z-10 bg-gradient-to-r from-black/90 via-black/70 to-black/10"
			/>
			<div className="max-w-xl px-7 pt-6 pb-7">
				<h1 className="font-semibold text-xs uppercase tracking-[0.14em]">
					Home
				</h1>
				<p className="mt-3 font-display font-extrabold text-[2.75rem] uppercase leading-[0.95] tracking-tight">
					{headline}
				</p>
				<p className="mt-3 max-w-md text-[15px] text-white/85 leading-snug">
					{install || !game.data
						? bestLine(best, servers.data !== undefined)
						: "Set your Team Fortress 2 folder in Settings to launch the game and install content."}
				</p>
				<div className="mt-6 flex flex-wrap items-center gap-2">
					{game.data && !install ? (
						<Button
							className="h-10 rounded-full bg-brand px-5 text-brand-foreground hover:bg-brand/90"
							onClick={() => onGo("settings")}
						>
							<SettingsIcon data-icon="inline-start" />
							Open Settings
						</Button>
					) : (
						<>
							<Button
								className="h-10 rounded-full bg-brand px-5 text-brand-foreground hover:bg-brand/90"
								disabled={!install || launch.isPending}
								onClick={() => launch.mutate(undefined)}
							>
								<PlayIcon className="fill-current" data-icon="inline-start" />
								Launch TF2
							</Button>
							<Button
								className={ON_ART}
								disabled={!(install && best) || connect.isPending}
								onClick={() =>
									best && connect.mutate({ address: connectTarget(best) })
								}
								variant="outline"
							>
								<UsersIcon data-icon="inline-start" />
								Join best server
							</Button>
						</>
					)}
				</div>
			</div>
			{current ? (
				<div className="absolute top-3 right-4 flex items-center gap-1 text-white/80 text-xs">
					<span className="truncate">
						We Are Titan{current.caption ? ` · ${current.caption}` : ""}
					</span>
					<Button
						aria-label="See the whole picture wall on titan.tf"
						className="text-white/80 hover:bg-white/10 hover:text-white"
						onClick={() => openSite.mutate({ path: "/weare" })}
						size="icon-sm"
						title="See the whole wall on titan.tf"
						variant="ghost"
					>
						<ExternalLinkIcon />
					</Button>
					{SCENES.length > 1 ? (
						<Button
							aria-label="Pause pictures"
							aria-pressed={scene.paused}
							className="text-white/80 hover:bg-white/10 hover:text-white"
							onClick={() => scene.setPaused((p) => !p)}
							size="icon-sm"
							title="Pause pictures"
							variant="ghost"
						>
							{scene.paused ? <PlayIcon /> : <PauseIcon />}
						</Button>
					) : null}
				</div>
			) : null}
		</section>
	);
}
