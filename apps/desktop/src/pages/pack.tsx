// One download's own page (#downloads/<key>): its picture, what it is, its
// screenshots, and everything that can be done with it.

import { PackIcon } from "@hype/ui/components/pack-icon";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	ChevronLeftIcon,
	DownloadIcon,
	ExternalLinkIcon,
	FolderOpenIcon,
	RefreshCwIcon,
	ShieldCheckIcon,
	Trash2Icon,
	WrenchIcon,
	XIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { DlButton, Logo, StateChip } from "../components/download-item";
import {
	type PackControls,
	usePackControls,
} from "../components/pack-controls";
import { PageBody } from "../components/page";
import { Picture } from "../components/picture";
import { type Extra, extraByKey } from "../lib/extras";
import { formatNumber, timeAgo } from "../lib/format";
import type { Art } from "../lib/pack-art";
import {
	packCount,
	packFigures,
	packSize,
	packTeam,
	relatedPacks,
	sizeText,
	type Team,
} from "../lib/pack-look";
import { isPicturesPack, savedToNote } from "../lib/pack-target";
import { cardArt, WE_ARE_TITAN } from "../lib/pictures-art";
import { useCommand } from "../lib/queries";
import type { PackView, ProgressEvent } from "../lib/types";

function Panel({ children, title }: { children: ReactNode; title: string }) {
	return (
		<section className="dl-panel">
			<h2>{title}</h2>
			{children}
		</section>
	);
}

/** The frame both kinds of page share: hero, screenshots, side panels. */
function Frame({
	actions,
	art,
	children,
	description,
	icon,
	live,
	name,
	onBack,
	team,
}: {
	actions: ReactNode;
	art: Art | null;
	children: ReactNode;
	description: string;
	icon?: ReactNode;
	live?: ReactNode;
	name: string;
	onBack: () => void;
	team: Team;
}) {
	const shots = art?.shots ?? [];
	return (
		<PageBody className="dl-page pt-6">
			<div data-team={team}>
				<BackLink onBack={onBack} />
				<div className="dl-hero" data-fit={art?.fit ? "" : undefined}>
					{art ? <Picture alt="" src={art.cover} /> : null}
					<div className="dl-scrim" />
					<div className="dl-hero-in">
						<Logo art={art} icon={icon} />
						<div className="dl-grow">
							<h1 className="dl-title">{name}</h1>
							<p>{description}</p>
						</div>
						<div className="dl-acts">{actions}</div>
					</div>
				</div>
				{live}
				<div
					className="dl-cols"
					data-bare={shots.length === 0 ? "" : undefined}
				>
					{shots.length > 0 ? (
						<div className="dl-shots">
							{shots.map((src, i) => (
								<Picture
									alt={`${name}, ${i + 1} of ${shots.length}`}
									key={src}
									src={src}
								/>
							))}
						</div>
					) : null}
					<div className="dl-side">{children}</div>
				</div>
			</div>
		</PageBody>
	);
}

/** Takes the focus, so the keyboard goes on from the top of the new page. */
function BackLink({ onBack }: { onBack: () => void }) {
	const ref = useRef<HTMLButtonElement>(null);
	useEffect(() => ref.current?.focus({ preventScroll: true }), []);
	return (
		<button className="dl-back" onClick={onBack} ref={ref} type="button">
			<ChevronLeftIcon aria-hidden="true" />
			Downloads
		</button>
	);
}

function PackActions({
	controls: { canFetch, on, state },
	pack,
}: {
	controls: PackControls;
	pack: PackView;
}) {
	if (state.kind === "running" || state.kind === "waiting") {
		return <DlButton big icon={<XIcon />} label="Cancel" onClick={on.cancel} />;
	}
	const update = pack.status === "outdated";
	return (
		<>
			{pack.local ? (
				<>
					<DlButton
						disabled={!canFetch}
						icon={<ShieldCheckIcon />}
						iconOnly
						label="Verify files"
						look="ghost"
						onClick={on.verify}
					/>
					<DlButton
						disabled={!canFetch}
						icon={<WrenchIcon />}
						iconOnly
						label="Repair"
						look="ghost"
						onClick={on.repair}
					/>
					<DlButton
						icon={<FolderOpenIcon />}
						iconOnly
						label="Open folder"
						look="ghost"
						onClick={on.openFolder}
					/>
					<DlButton
						icon={<Trash2Icon />}
						iconOnly
						label="Uninstall"
						look="ghost"
						onClick={on.uninstall}
					/>
				</>
			) : null}
			{update || pack.status === "not_installed" ? (
				<DlButton
					big
					disabled={!canFetch}
					icon={update ? <RefreshCwIcon /> : <DownloadIcon />}
					label={update ? "Update" : "Install"}
					look="brand"
					onClick={on.install}
				/>
			) : (
				<StateChip state={state} />
			)}
		</>
	);
}

/** The strip under the picture while the pack runs, or why it failed. */
function Live({
	pack,
	progress,
	state,
}: {
	pack: PackView;
	progress?: ProgressEvent;
	state: PackControls["state"];
}) {
	if (state.kind === "failed") {
		return progress?.message ? (
			<div className="dl-activity" data-failed="" role="alert">
				{progress.message}
			</div>
		) : null;
	}
	if (state.kind !== "running" && state.kind !== "waiting") {
		return null;
	}
	const figures =
		progress && progress.bytesTotal > 0
			? `${sizeText(progress.bytesDone)} of ${sizeText(progress.bytesTotal)}`
			: null;
	const files =
		!figures && progress && progress.filesTotal > 0
			? `${formatNumber(progress.filesDone)} of ${formatNumber(progress.filesTotal)} files`
			: null;
	const speed =
		progress?.phase === "downloading" && progress.bytesPerSec > 0
			? `${sizeText(progress.bytesPerSec)} a second`
			: null;
	return (
		<div className="dl-activity">
			<div className="dl-grow">
				<div className="dl-line">
					<b>
						{state.label}
						{state.kind === "running" && state.percent !== null
							? ` ${state.percent}%`
							: ""}
					</b>
					<span>{[figures ?? files, speed].filter(Boolean).join(" · ")}</span>
				</div>
				<Progress
					aria-label={`${pack.name}: ${state.label}`}
					className="dl-bar"
					value={state.percent}
				/>
			</div>
		</div>
	);
}

const DAY = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
});

function PackFacts({ pack }: { pack: PackView }) {
	const [count, ...noun] = packCount(pack).split(" ");
	const published = pack.remote?.publishedAt
		? new Date(pack.remote.publishedAt)
		: null;
	return (
		<Panel title="About this pack">
			<dl className="dl-facts">
				<div>
					<dt>{pack.remote ? "Download size" : "Size"}</dt>
					<dd>{sizeText(packSize(pack))}</dd>
				</div>
				<div>
					<dt className="capitalize">{noun.join(" ")}</dt>
					<dd>{count}</dd>
				</div>
				{published && !Number.isNaN(published.getTime()) ? (
					<div data-words="">
						<dt>Last changed</dt>
						<dd>{DAY.format(published)}</dd>
					</div>
				) : null}
				{pack.local ? (
					<div data-words="">
						<dt>Installed</dt>
						<dd>{timeAgo(pack.local.installedAt)}</dd>
					</div>
				) : null}
			</dl>
		</Panel>
	);
}

function PackPage({
	onBack,
	onOpen,
	pack,
	packs,
	progress,
	tf2Found,
}: {
	onBack: () => void;
	onOpen: (key: string) => void;
	pack: PackView;
	packs: PackView[];
	progress?: ProgressEvent;
	tf2Found: boolean;
}) {
	const controls = usePackControls(pack, progress, tf2Found);
	const art = cardArt(pack.key);
	const related = relatedPacks(pack.key, packs);
	return (
		<>
			<Frame
				actions={<PackActions controls={controls} pack={pack} />}
				art={art}
				description={pack.description}
				icon={<PackIcon name={pack.name} pack={pack.key} />}
				live={<Live pack={pack} progress={progress} state={controls.state} />}
				name={pack.name}
				onBack={onBack}
				team={packTeam(pack.key)}
			>
				<PackFacts pack={pack} />
				{related.length > 0 ? (
					<Panel title="Goes with">
						{related.map((other) => (
							<button
								className="dl-part"
								key={other.key}
								onClick={() => onOpen(other.key)}
								type="button"
							>
								<Logo
									art={cardArt(other.key)}
									icon={<PackIcon name={other.name} pack={other.key} />}
								/>
								<span>
									<b>{other.name}</b>
									<small>{packFigures(other)}</small>
								</span>
							</button>
						))}
					</Panel>
				) : null}
				<Panel title="Where it goes">
					<p>
						{isPicturesPack(pack)
							? savedToNote(pack.folder ?? "your Pictures folder")
							: "Into TF2's custom folder, in a folder of its own. Uninstall removes only this pack."}
					</p>
				</Panel>
				{art ? (
					<Panel title="Picture credits">
						<p>
							{pack.key === WE_ARE_TITAN
								? "Titan players, from the We Are Titan site."
								: "Team Fortress 2 wiki, Machine Attacks, the maps' makers and Titan's own map pictures."}
						</p>
					</Panel>
				) : null}
			</Frame>
			{controls.dialog}
		</>
	);
}

function ExtraPage({ extra, onBack }: { extra: Extra; onBack: () => void }) {
	const open = useCommand("open_link");
	const credit = [
		extra.by,
		extra.released ? `released ${extra.released}` : null,
	].filter(Boolean);
	return (
		<Frame
			actions={[...extra.links].reverse().map(([label, url]) => {
				const main = url === extra.links[0]?.[1];
				return (
					<DlButton
						big
						icon={<ExternalLinkIcon />}
						key={url}
						label={label}
						look={main ? "brand" : "ghost"}
						name={`${extra.name}: ${label}`}
						onClick={() => open.mutate({ url })}
					/>
				);
			})}
			art={extra.art}
			description={extra.description}
			name={extra.name}
			onBack={onBack}
			team={extra.team}
		>
			<Panel title="Where it goes">
				<p>{extra.use}</p>
			</Panel>
			<Panel title="How to get it">
				<p>
					It opens in your browser. Titan Desktop does not install or update it.
				</p>
			</Panel>
			{credit.length > 0 ? (
				<Panel title={extra.by ? "Made by" : "Released"}>
					<p>{extra.by ? `${credit.join(", ")}.` : `${extra.released}.`}</p>
				</Panel>
			) : null}
		</Frame>
	);
}

export function DownloadPage({
	item,
	loading,
	onBack,
	onOpen,
	packs,
	progress,
	tf2Found,
}: {
	item: string;
	loading: boolean;
	onBack: () => void;
	onOpen: (key: string) => void;
	packs: PackView[];
	progress: Partial<Record<string, ProgressEvent>>;
	tf2Found: boolean;
}) {
	const extra = extraByKey(item);
	if (extra) {
		return <ExtraPage extra={extra} key={item} onBack={onBack} />;
	}
	const pack = packs.find((p) => p.key === item);
	if (pack) {
		return (
			<PackPage
				key={item}
				onBack={onBack}
				onOpen={onOpen}
				pack={pack}
				packs={packs}
				progress={progress[item]}
				tf2Found={tf2Found}
			/>
		);
	}
	return (
		<PageBody className="dl-page pt-6">
			<BackLink onBack={onBack} />
			{loading ? (
				<Skeleton className="aspect-[21/8] rounded-3xl" />
			) : (
				<p className="dl-empty">This download is not on Titan any more.</p>
			)}
		</PageBody>
	);
}
