"use client";

import type { AdminBadge } from "@hype/contracts/admin-xp";
import type { ContributorLevel } from "@hype/contracts/contributor-levels";
import type { PlayerMedals } from "@hype/contracts/medal-progress";
import type { PlayerLevelsResponse } from "@hype/contracts/player-levels";
import type {
	PlayerSeasonsResponse,
	SeasonsResponse,
} from "@hype/contracts/progression";
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import { useQuery } from "@tanstack/react-query";
import type { Route } from "next";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";

import type {
	Medal,
	MedalSources,
} from "@/components/inventory/medals/medal-catalog";
import { MedalArt3D } from "@/components/inventory/medals/medal-model";
import { api } from "@/lib/api-client";
import { formatNumberFull } from "@/lib/format";

import { ProfileMedalPopover } from "./profile-medal-popover";
import {
	earnedShelves,
	inspectMedal,
	type MedalInspection,
	type MedalShelf,
	profileMedalSources,
	SHELF_SHOWN,
	windowFamily,
} from "./profile-medals-model";
import { StaffLevelShelfView } from "./profile-medals-staff";
import { staffLevelShelves } from "./profile-medals-staff-model";

// The big view (ramka on a desktop, a half-screen sheet on a phone) loads
// when a medal is first opened.
const MedalViewer = dynamic(() =>
	import("@/components/inventory/medals/medal-viewer").then(
		(m) => m.MedalViewer
	)
);

/** A medal's picture on the card (px). */
const ART = 52;
/** Medals and seasons change slowly: a profile opened again reuses them. */
const STALE_MS = 5 * 60_000;
/** The open medal in the address (?medal=), so Back closes it. */
const PARAM = "medal";

const enc = encodeURIComponent;

/** One read, shared by key with the other cards that make it. */
function useRead<T>(key: readonly unknown[], path: string, enabled = true) {
	return useQuery({
		enabled,
		queryFn: () => api.get<T>(path),
		queryKey: key,
		retry: false,
		staleTime: STALE_MS,
	});
}

/** The address with `?medal=` set or removed, the rest kept. */
function hrefWith(id: string | null): string {
	const url = new URL(window.location.href);
	if (id) {
		url.searchParams.set(PARAM, id);
	} else {
		url.searchParams.delete(PARAM);
	}
	return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Profile column: every medal the player has earned, family by family (#769),
 * for any visitor. A career, season or rebirth medal opens a popover on that
 * one medal (#1331), a bottom sheet on a phone; the badge window with its
 * whole family (#773) opens from the level chips in the profile header. The
 * others open the medal big, a half-screen sheet on a phone. The level
 * badges of a staff member's Team level and a contributor's level (#1240)
 * lead the card, every rank or level reached, each with its own popover
 * (#1333). The owner gets a link to every medal, earned or not. Draws
 * nothing until the medals are read, or when they can't be (private).
 */
export function ProfileMedalsCard({
	adminBadge = null,
	career,
	contributorLevel = null,
	isOwner,
	name,
	rebirths,
	steamId,
}: {
	/** A staff member's Team level (rank, level, XP), null for players. */
	adminBadge?: AdminBadge | null;
	career: number;
	/** A contributor's level from GitHub work, null when none or hidden. */
	contributorLevel?: ContributorLevel | null;
	isOwner: boolean;
	name: string;
	rebirths?: number;
	steamId: string;
}) {
	const medals = useRead<PlayerMedals>(
		["medals", "players", steamId],
		`/api/medals/players/${enc(steamId)}`
	);
	const levels = useRead<PlayerLevelsResponse>(
		["social", "profiles", steamId, "levels"],
		`/api/social/profiles/${enc(steamId)}/levels`
	);
	const seasons = useRead<PlayerSeasonsResponse>(
		["progression", "seasons", "players", steamId],
		`/api/progression/seasons/players/${enc(steamId)}`
	);
	const overview = useRead<SeasonsResponse>(
		["seasons", "overview"],
		"/api/progression/seasons"
	);
	const ready =
		medals.isSuccess &&
		!levels.isPending &&
		!seasons.isPending &&
		!overview.isPending;
	const sources = useMemo<MedalSources | null>(
		() =>
			ready
				? profileMedalSources({
						levels: levels.data ?? null,
						medals: medals.data ?? null,
						now: new Date(),
						seasonList: overview.data?.items ?? [],
						seasons: seasons.data ?? null,
					})
				: null,
		[ready, levels.data, medals.data, overview.data, seasons.data]
	);
	const shelves = useMemo(
		() => (sources ? earnedShelves(sources) : []),
		[sources]
	);
	const levelShelves = useMemo(
		() => staffLevelShelves({ adminBadge, contributorLevel }),
		[adminBadge, contributorLevel]
	);
	const params = useSearchParams();
	// Opening a medal adds a history entry, so Back closes it; one that was
	// in the address on arrival closes without leaving the page.
	const pushed = useRef<boolean>(false);
	const viewable = useMemo(
		() =>
			shelves.flatMap((s) => (windowFamily(s.family) === null ? s.medals : [])),
		[shelves]
	);
	const openId = params.get(PARAM);
	const open = viewable.find((m) => m.id === openId) ?? null;
	const [viewerUsed, setViewerUsed] = useState(false);
	if (open && !viewerUsed) {
		setViewerUsed(true);
	}

	if (!sources || shelves.length + levelShelves.length === 0) {
		return null;
	}
	const earned =
		shelves.reduce((n, s) => n + s.medals.length, 0) +
		levelShelves.reduce((n, s) => n + s.items.length, 0);
	const who = isOwner ? "You" : name;
	const inspect = (m: Medal) => inspectMedal(m, sources, { career, rebirths });
	const select = (m: Medal) =>
		window.history.replaceState(window.history.state, "", hrefWith(m.id));
	return (
		<Card size="sm">
			<CardHeader>
				<CardTitle>Medals</CardTitle>
				<CardDescription>{formatNumberFull(earned)} earned</CardDescription>
				{isOwner ? (
					<CardAction>
						<Link
							className="font-semibold text-brand-text text-xs hover:underline"
							href={"/inventory/medals" as Route}
						>
							All medals
						</Link>
					</CardAction>
				) : null}
			</CardHeader>
			<CardContent className="space-y-4">
				{levelShelves.map((s) => (
					<StaffLevelShelfView key={s.id} shelf={s} who={who} />
				))}
				{shelves.map((s) => (
					<Shelf
						inspect={inspect}
						key={s.title}
						onOpen={(m) => {
							pushed.current = true;
							window.history.pushState(null, "", hrefWith(m.id));
						}}
						shelf={s}
						who={who}
					/>
				))}
			</CardContent>
			{viewerUsed ? (
				<MedalViewer
					medal={open}
					medals={viewable}
					onClose={() => {
						if (pushed.current) {
							pushed.current = false;
							window.history.back();
						} else {
							window.history.replaceState(
								window.history.state,
								"",
								hrefWith(null)
							);
						}
					}}
					onSelect={select}
				/>
			) : null}
		</Card>
	);
}

function Shelf({
	inspect,
	onOpen,
	shelf,
	who,
}: {
	inspect: (medal: Medal) => MedalInspection | null;
	onOpen: (medal: Medal) => void;
	shelf: MedalShelf;
	who: string;
}) {
	const [all, setAll] = useState(false);
	const id = `profile-medals-${shelf.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
	const more = shelf.medals.length - SHELF_SHOWN;
	const shown = all ? shelf.medals : shelf.medals.slice(0, SHELF_SHOWN);
	return (
		<section aria-labelledby={id} className="space-y-1.5">
			<div className="flex items-baseline justify-between gap-2">
				<h3 className="font-semibold text-xs" id={id}>
					{shelf.title}
				</h3>
				<span className="text-muted-foreground text-xs tabular-nums">
					{formatNumberFull(shelf.medals.length)}
				</span>
			</div>
			<ul className="grid grid-cols-4 gap-1">
				{shown.map((m) => {
					const inspection = inspect(m);
					return (
						<li className="flex" key={m.id} title={m.detail ?? m.name}>
							{inspection ? (
								<ProfileMedalPopover
									inspection={inspection}
									medal={m}
									who={who}
								>
									<MedalFace medal={m} />
								</ProfileMedalPopover>
							) : (
								<button
									aria-haspopup="dialog"
									className="flex w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
									onClick={() => onOpen(m)}
									type="button"
								>
									<MedalFace medal={m} />
								</button>
							)}
						</li>
					);
				})}
			</ul>
			{more > 0 ? (
				<button
					aria-expanded={all}
					className="font-semibold text-brand-text text-xs hover:underline"
					onClick={() => setAll(!all)}
					type="button"
				>
					{all
						? "Show fewer"
						: `Show all ${formatNumberFull(shelf.medals.length)}`}
				</button>
			) : null}
		</section>
	);
}

function MedalFace({ medal }: { medal: Medal }) {
	return (
		<span className="flex w-full flex-col items-center gap-1 rounded-md px-0.5 py-1 text-center transition-colors hover:bg-muted/60">
			<MedalArt3D art={medal.art} calm size={ART} />
			<span className="line-clamp-2 text-[11px] text-muted-foreground leading-tight">
				{medal.name}
			</span>
		</span>
	);
}
