import { Button } from "@hype/ui/components/button";
import { PackIcon } from "@hype/ui/components/pack-icon";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "cn";
import {
	ChevronRightIcon,
	DownloadIcon,
	LockIcon,
	RefreshCwIcon,
	StarIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { useFavorites } from "../lib/favorites";
import { formatBytes, formatNumber } from "../lib/format";
import { diskShares, fillOf, topServers } from "../lib/home";
import { serverArt } from "../lib/map-art";
import { packArt } from "../lib/pack-art";
import { packSize, packTeam, sizeText } from "../lib/pack-look";
import { canFetchPack } from "../lib/pack-target";
import {
	isActivePhase,
	useCommand,
	useContent,
	useContentProgress,
	useServers,
} from "../lib/queries";
import { connectTarget, serverName } from "../lib/servers";
import { errorMessage } from "../lib/tauri";
import type { PackView, ProgressEvent, Server } from "../lib/types";
import { useInstalls } from "./install-provider";
import { isPackRunning } from "./pack-controls";
import { Picture } from "./picture";

/** One Home card: a bold capital title, an optional action, its content. */
export function HomeCard({
	action,
	children,
	className,
	title,
}: {
	action?: ReactNode;
	children: ReactNode;
	className?: string;
	title: string;
}) {
	return (
		<section
			aria-label={title}
			className={cn(
				"@container flex min-w-0 flex-col gap-4 rounded-3xl bg-card p-5",
				className
			)}
		>
			<div className="flex min-h-8 items-center gap-3">
				<h2 className="font-display font-extrabold text-[15px] uppercase tracking-tight">
					{title}
				</h2>
				{action ? (
					<div className="ml-auto flex items-center gap-2">{action}</div>
				) : null}
			</div>
			{children}
		</section>
	);
}

/** The card's way to its full page: "All servers ›". */
export function OpenPage({
	label,
	onClick,
}: {
	label: string;
	onClick: () => void;
}) {
	return (
		<Button
			className="h-8 rounded-full px-2 font-semibold text-muted-foreground text-xs hover:text-foreground"
			onClick={onClick}
			variant="ghost"
		>
			{label}
			<ChevronRightIcon data-icon="inline-end" />
		</Button>
	);
}

/** "Southeast Asia (Singapore)" is "Singapore"; else the region as given. */
const placeOf = (server: Server) =>
	/\(([^)]+)\)\s*$/u.exec(server.regionName)?.[1] ??
	(server.regionName || server.region);

/** One server: star, map picture, name, map and place, players, Connect. */
function ServerRow({
	connect,
	pending,
	server,
}: {
	connect: (address: string) => void;
	pending: boolean;
	server: Server;
}) {
	const { isFavorite, toggle, pending: starring } = useFavorites();
	const name = serverName(server);
	const players = server.state?.players ?? 0;
	const slots = server.state?.slots ?? 0;
	// As on the Servers page: a full server can still be tried.
	const full = slots > 0 && players >= slots;
	const favourite = isFavorite(server);
	const art = serverArt(server);
	const map = server.state?.mapName || server.state?.map || "-";
	return (
		<li className="flex min-w-0 items-center gap-3 rounded-2xl px-2 py-2 hover:bg-tint">
			<Button
				aria-label={favourite ? `Unfavourite ${name}` : `Favourite ${name}`}
				aria-pressed={favourite}
				className="shrink-0 text-muted-foreground hover:text-foreground"
				disabled={starring}
				onClick={() => toggle(server)}
				size="icon-sm"
				variant="ghost"
			>
				<StarIcon
					className={cn(favourite && "fill-brand text-brand")}
				/>
			</Button>
			<div className="h-11 w-[4.5rem] shrink-0 overflow-hidden rounded-lg bg-muted">
				{art ? (
					<Picture
						alt=""
						className="size-full object-cover"
						loading="lazy"
						size={[160, 90]}
						src={art}
					/>
				) : null}
			</div>
			<div className="min-w-0 flex-1">
				<div className="flex min-w-0 items-center gap-1.5">
					<span className="truncate font-semibold text-[15px]" title={name}>
						{name}
					</span>
					{server.state?.locked ? (
						<LockIcon
							aria-label="Password"
							className="size-3.5 shrink-0 text-muted-foreground"
							role="img"
						/>
					) : null}
				</div>
				<div className="truncate text-muted-foreground text-sm" title={map}>
					{map} · {placeOf(server)}
				</div>
			</div>
			<div className="@max-md:hidden w-28 shrink-0">
				<p className="text-muted-foreground text-xs">
					<span className="font-semibold text-foreground tabular-nums">
						{players}
					</span>{" "}
					/ {slots} players
				</p>
				<div
					aria-hidden="true"
					className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted"
				>
					<div
						className="h-full rounded-full bg-brand"
						style={{ width: `${fillOf(players, slots) * 100}%` }}
					/>
				</div>
			</div>
			<Button
				aria-label={full ? `Full: connect to ${name}` : `Connect to ${name}`}
				className={cn(
					"h-9 shrink-0 rounded-full px-4 font-semibold",
					!full && players > 0 && "bg-brand text-brand-foreground hover:bg-brand/90"
				)}
				disabled={pending}
				onClick={() => connect(connectTarget(server))}
				variant={full || players === 0 ? "secondary" : "default"}
			>
				{full ? "Full" : "Connect"}
			</Button>
		</li>
	);
}

/** Live servers, favourites first, each with its map and Connect. */
export function ServersCard({ onGo }: { onGo: (page: string) => void }) {
	const servers = useServers();
	const { favorites } = useFavorites();
	const connect = useCommand("connect_server");
	const all = servers.data ?? [];
	const live = all.filter((s) => s.live);
	const top = topServers(all, favorites, 4);

	let body: ReactNode;
	if (servers.isPending) {
		body = <Skeleton className="h-32" />;
	} else if (servers.error && !servers.data) {
		body = (
			<p className="text-destructive text-sm" role="alert">
				Couldn't load servers: {errorMessage(servers.error)}
			</p>
		);
	} else if (top.length === 0) {
		body = (
			<p className="text-muted-foreground text-sm">
				No Titan server is online right now.
			</p>
		);
	} else {
		body = (
			<>
				<ul className="-mx-2 -my-1 flex flex-col">
					{top.map((server) => (
						<ServerRow
							connect={(address) => connect.mutate({ address })}
							key={server.serverId}
							pending={connect.isPending}
							server={server}
						/>
					))}
				</ul>
				<p className="mt-auto text-muted-foreground text-sm">
					{formatNumber(live.length)}{" "}
					{live.length === 1 ? "server" : "servers"} live now. Favourites come
					first.
				</p>
			</>
		);
	}

	return (
		<HomeCard
			action={<OpenPage label="All servers" onClick={() => onGo("servers")} />}
			title="Live servers"
		>
			{body}
		</HomeCard>
	);
}

/** A big number over its label. */
export function Figure({
	label,
	strong = false,
	value,
}: {
	label: string;
	strong?: boolean;
	value: string;
}) {
	return (
		<div className="flex min-w-0 flex-col-reverse">
			<dt className="mt-0.5 text-muted-foreground text-sm">{label}</dt>
			<dd
				className={cn(
					"ln-figure truncate font-display font-extrabold text-[1.75rem] leading-none",
					strong && "text-brand"
				)}
			>
				{value}
			</dd>
		</div>
	);
}

const TEAM_COLOUR: Record<ReturnType<typeof packTeam>, string> = {
	blu: "var(--ln-blu)",
	brand: "var(--brand)",
	grn: "var(--ln-grn)",
	red: "var(--ln-red)",
};

/** The disk the packs use, one team-coloured part per pack. */
function DiskBar({ packs }: { packs: readonly PackView[] }) {
	const shares = diskShares(packs);
	if (shares.length === 0) {
		return null;
	}
	return (
		<div
			aria-label={`On disk: ${shares.map((s) => `${s.name} ${sizeText(s.bytes)}`).join(", ")}`}
			className="flex h-2 gap-0.5 overflow-hidden rounded-full"
			role="img"
		>
			{shares.map((s) => (
				<span
					className="h-full min-w-1 first:rounded-l-full last:rounded-r-full"
					key={s.key}
					style={{
						background: TEAM_COLOUR[packTeam(s.key)],
						flexGrow: s.part,
					}}
					title={`${s.name} · ${sizeText(s.bytes)}`}
				/>
			))}
		</div>
	);
}

/** One pack on the card: its logo, name, a line and one button. */
function PackLine({
	action,
	line,
	pack,
}: {
	action: ReactNode;
	line: string;
	pack: PackView;
}) {
	const art = packArt(pack.key);
	return (
		<div className="flex min-w-0 items-center gap-3 rounded-2xl bg-tint px-3 py-2.5">
			<span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-xl [&_svg]:size-7">
				{art ? (
					<Picture
						alt=""
						className="size-full object-contain"
						size={[256, 256]}
						src={art.logo}
					/>
				) : (
					<PackIcon name={pack.name} pack={pack.key} />
				)}
			</span>
			<div className="min-w-0 flex-1">
				<p className="truncate font-semibold text-[15px]">{pack.name}</p>
				<p className="truncate text-muted-foreground text-sm">{line}</p>
			</div>
			{action}
		</div>
	);
}

/** Installed packs, updates, disk use by pack, and the next pack to get. */
export function DownloadsCard({ onGo }: { onGo: (page: string) => void }) {
	const content = useContent();
	const progress = useContentProgress();
	const installs = useInstalls();
	const { data } = content;
	const packs = data?.packs ?? [];
	const tf2 = Boolean(data?.tf2Found);
	const installed = packs.filter((p) => p.local);
	const updates = packs.filter(
		(p) =>
			p.remote && p.status === "outdated" && !isPackRunning(p, progress[p.key])
	);
	// Without TF2, only Pictures packs can be updated.
	const toUpdate = updates.filter((p) => canFetchPack(p, tf2));
	const running =
		installs.busy ||
		installs.queued.length > 0 ||
		packs.some((p) => isPackRunning(p, progress[p.key]));
	const active = Object.values(progress).filter(
		(event): event is ProgressEvent =>
			Boolean(event) && isActivePhase(event?.phase)
	);
	const total = active.reduce((sum, e) => sum + e.bytesTotal, 0);
	const done = active.reduce((sum, e) => sum + e.bytesDone, 0);
	const size = installed.reduce((sum, p) => sum + (p.local?.size ?? 0), 0);
	const core = packs.find((p) => p.key === "core" && p.remote);
	const next = toUpdate[0] ?? updates[0];

	let note: string | null = null;
	if (data?.offlineReason) {
		note = `Can't reach Titan: ${data.offlineReason}`;
	} else if (data && !tf2) {
		note = "TF2 not found. Choose its folder above to install content.";
	}

	const action =
		toUpdate.length > 0 ? (
			<Button
				className="h-9 rounded-full px-4 font-semibold"
				disabled={running}
				onClick={() => installs.enqueue(toUpdate.map((p) => p.key))}
				variant="secondary"
			>
				<RefreshCwIcon data-icon="inline-start" />
				Update all
			</Button>
		) : (
			<OpenPage label="All packs" onClick={() => onGo("downloads")} />
		);

	let body: ReactNode;
	if (content.isPending) {
		body = <Skeleton className="h-28" />;
	} else if (installed.length === 0) {
		body = (
			<>
				<p className="text-muted-foreground text-sm leading-snug">
					{note ??
						"Nothing installed yet. Start with the pack every Titan server needs."}
				</p>
				{core ? (
					<PackLine
						action={
							<Button
								className="h-9 shrink-0 rounded-full bg-brand px-4 font-semibold text-brand-foreground hover:bg-brand/90"
								disabled={running || !canFetchPack(core, tf2)}
								onClick={() => installs.enqueue([core.key])}
							>
								<DownloadIcon data-icon="inline-start" />
								Install
							</Button>
						}
						line={sizeText(packSize(core))}
						pack={core}
					/>
				) : null}
			</>
		);
	} else {
		body = (
			<>
				<dl className="grid grid-cols-3 gap-3">
					<Figure
						label={installed.length === 1 ? "pack installed" : "packs installed"}
						value={formatNumber(installed.length)}
					/>
					<Figure
						label={updates.length === 1 ? "update waiting" : "updates waiting"}
						strong={updates.length > 0}
						value={formatNumber(updates.length)}
					/>
					<Figure label="on disk" value={sizeText(size)} />
				</dl>
				<DiskBar packs={packs} />
				{running && total > 0 ? (
					<div className="space-y-1.5">
						<Progress aria-label="All downloads" value={(done / total) * 100} />
						<p className="font-mono font-semibold text-xs tabular-nums">
							Downloading · {formatBytes(done)} of {formatBytes(total)}
						</p>
					</div>
				) : null}
				{!running && next ? (
					<PackLine
						action={
							<Button
								className="h-9 shrink-0 rounded-full px-4 font-semibold"
								disabled={!canFetchPack(next, tf2)}
								onClick={() => installs.enqueue([next.key])}
								variant="ghost"
							>
								Update
							</Button>
						}
						line="Update ready"
						pack={next}
					/>
				) : null}
				{note ? <p className="text-muted-foreground text-sm">{note}</p> : null}
				{!(running || next || note) ? (
					<p className="text-muted-foreground text-sm">
						{installed.length === packs.length
							? "Everything is installed and up to date."
							: "Everything you installed is up to date."}
					</p>
				) : null}
			</>
		);
	}

	return (
		<HomeCard action={action} title="Downloads">
			{body}
		</HomeCard>
	);
}
