import { Button } from "@hype/ui/components/button";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "cn";
import {
	ArrowRightIcon,
	DownloadIcon,
	LockIcon,
	PlayIcon,
	StarIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { useFavorites } from "../lib/favorites";
import { formatBytes, formatNumber } from "../lib/format";
import { topServers } from "../lib/home";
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
import type { ProgressEvent, Server } from "../lib/types";
import { useInstalls } from "./install-provider";
import { isPackRunning } from "./pack-controls";

/** One Home card: a small capital title, an optional link, its content. */
export function HomeCard({
	action,
	children,
	title,
}: {
	action?: ReactNode;
	children: ReactNode;
	title: string;
}) {
	return (
		<section
			aria-label={title}
			className="flex min-w-0 flex-col gap-4 rounded-3xl bg-card p-5"
		>
			<div className="flex min-h-8 items-center gap-3">
				<h2 className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.14em]">
					{title}
				</h2>
				{action ? <div className="ml-auto">{action}</div> : null}
			</div>
			{children}
		</section>
	);
}

/** The card's way to its full page. */
export function OpenPage({
	label,
	onClick,
}: {
	label: string;
	onClick: () => void;
}) {
	return (
		<Button
			className="rounded-full"
			onClick={onClick}
			size="sm"
			variant="ghost"
		>
			{label}
			<ArrowRightIcon data-icon="inline-end" />
		</Button>
	);
}

/** One server on Home: name, map, players and Connect. */
function ServerRow({
	connect,
	favourite,
	pending,
	server,
}: {
	connect: (address: string) => void;
	favourite: boolean;
	pending: boolean;
	server: Server;
}) {
	const name = serverName(server);
	// As on the Servers page: a full server can still be tried.
	const full = server.state
		? server.state.players >= server.state.slots
		: false;
	return (
		<li className="flex min-w-0 items-center gap-3 rounded-xl px-2 py-2 hover:bg-tint">
			<div className="min-w-0 flex-1">
				<div className="flex min-w-0 items-center gap-1.5">
					{favourite ? (
						<StarIcon
							aria-label="Favourite"
							className="size-3.5 shrink-0 fill-accent-yellow text-accent-yellow"
							role="img"
						/>
					) : null}
					<span className="truncate font-semibold text-sm" title={name}>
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
				<div className="truncate text-muted-foreground text-xs">
					{server.state?.mapName || server.state?.map || "-"}
				</div>
			</div>
			<span className="shrink-0 font-display font-extrabold text-sm tabular-nums">
				{server.state?.players ?? 0}/{server.state?.slots ?? 0}
			</span>
			<Button
				aria-label={full ? `Full: connect to ${name}` : `Connect to ${name}`}
				className={cn(
					"shrink-0 rounded-full",
					!full && "bg-brand text-brand-foreground hover:bg-brand/90"
				)}
				disabled={pending}
				onClick={() => connect(connectTarget(server))}
				size="sm"
				variant={full ? "outline" : "default"}
			>
				<PlayIcon data-icon="inline-start" />
				{full ? "Full" : "Connect"}
			</Button>
		</li>
	);
}

/** The busiest live servers, favourites first, each with Connect. */
export function ServersCard({ onGo }: { onGo: (page: string) => void }) {
	const servers = useServers();
	const { isFavorite, favorites } = useFavorites();
	const connect = useCommand("connect_server");
	const all = servers.data ?? [];
	const live = all.filter((s) => s.live);
	const playing = live.reduce((sum, s) => sum + (s.state?.players ?? 0), 0);
	const top = topServers(all, favorites);

	let body: ReactNode;
	if (servers.isPending) {
		body = <Skeleton className="h-40" />;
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
			<ul className="-mx-2 flex flex-col">
				{top.map((server) => (
					<ServerRow
						connect={(address) => connect.mutate({ address })}
						favourite={isFavorite(server)}
						key={server.serverId}
						pending={connect.isPending}
						server={server}
					/>
				))}
			</ul>
		);
	}

	return (
		<HomeCard
			action={<OpenPage label="All servers" onClick={() => onGo("servers")} />}
			title="Servers"
		>
			{servers.data ? (
				<p className="font-display font-extrabold text-2xl leading-none tracking-tight">
					{formatNumber(playing)} playing
					<span className="ml-2 font-normal font-sans text-muted-foreground text-sm tracking-normal">
						on {formatNumber(live.length)} of {formatNumber(all.length)} servers
					</span>
				</p>
			) : null}
			{body}
		</HomeCard>
	);
}

function Figure({ label, value }: { label: string; value: string }) {
	return (
		<div className="flex min-w-0 flex-col-reverse">
			<dt className="mt-1 font-semibold text-[11px] text-muted-foreground uppercase tracking-[0.08em]">
				{label}
			</dt>
			<dd className="ln-figure truncate font-display font-extrabold text-2xl">
				{value}
			</dd>
		</div>
	);
}

/** Installed packs, updates waiting, Update all and the disk they use. */
export function DownloadsCard({ onGo }: { onGo: (page: string) => void }) {
	const content = useContent();
	const progress = useContentProgress();
	const installs = useInstalls();
	const { data } = content;
	const packs = data?.packs ?? [];
	const installed = packs.filter((p) => p.local);
	const updates = packs.filter(
		(p) =>
			p.remote && p.status === "outdated" && !isPackRunning(p, progress[p.key])
	);
	// Without TF2, only Pictures packs can be updated.
	const toUpdate = updates.filter((p) =>
		canFetchPack(p, Boolean(data?.tf2Found))
	);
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

	let status = "Checking your packs…";
	if (data?.offlineReason) {
		status = `Can't reach Titan: ${data.offlineReason}`;
	} else if (data && !data.tf2Found) {
		status = "TF2 not found. Set its folder in Settings to install content.";
	} else if (running) {
		status = "Downloading…";
	} else if (updates.length > 0) {
		status = `${formatNumber(updates.length)} ${updates.length === 1 ? "pack has" : "packs have"} an update waiting.`;
	} else if (data) {
		status =
			installed.length === packs.length
				? "Everything is installed and up to date."
				: "Everything you installed is up to date.";
	}

	return (
		<HomeCard
			action={<OpenPage label="All packs" onClick={() => onGo("downloads")} />}
			title="Downloads"
		>
			{content.isPending ? (
				<Skeleton className="h-24" />
			) : (
				<dl className="grid grid-cols-3 gap-3">
					<Figure
						label="Installed"
						value={`${formatNumber(installed.length)}/${formatNumber(packs.length)}`}
					/>
					<Figure label="Updates" value={formatNumber(updates.length)} />
					<Figure label="On disk" value={formatBytes(size)} />
				</dl>
			)}
			<p className="text-muted-foreground text-sm">{status}</p>
			{running && total > 0 ? (
				<div className="space-y-1.5">
					<Progress aria-label="All downloads" value={(done / total) * 100} />
					<p className="font-mono font-semibold text-xs tabular-nums">
						{formatBytes(done)} of {formatBytes(total)}
					</p>
				</div>
			) : null}
			<div>
				<Button
					className="rounded-full"
					disabled={toUpdate.length === 0 || running || installs.busy}
					onClick={() => installs.enqueue(toUpdate.map((p) => p.key))}
					variant="secondary"
				>
					<DownloadIcon data-icon="inline-start" />
					Update all ({formatNumber(toUpdate.length)})
				</Button>
			</div>
		</HomeCard>
	);
}
