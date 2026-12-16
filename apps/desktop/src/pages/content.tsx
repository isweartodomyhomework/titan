// Downloads: every Titan pack by section, then the HUDs, mods and pictures
// that open in the browser. One download's own page is pages/pack.tsx, at
// #downloads/<key>; this list stays mounted behind it, so the search and the
// scroll position are still there on the way back.
import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Skeleton } from "@hype/ui/components/skeleton";
import { cn } from "cn";
import { DownloadIcon, RefreshCwIcon, WifiOffIcon } from "lucide-react";
import { useRef, useState } from "react";

import { DlButton } from "../components/download-item";
import {
	Activity,
	AllInstalled,
	DownloadsSection,
	DownloadsTop,
} from "../components/downloads-head";
import { ExtraItem } from "../components/extras-section";
import { useInstalls } from "../components/install-provider";
import { isPackRunning } from "../components/pack-controls";
import { PackRow } from "../components/pack-row";
import { PageBody } from "../components/page";
import { NO_PACKS } from "../lib/empty-states";
import { EXTRAS, type Extra } from "../lib/extras";
import { formatNumber } from "../lib/format";
import { goBack } from "../lib/nav-history";
import { packSize, sizeText } from "../lib/pack-look";
import { bulkLabel, groupPacks, matchesSearch } from "../lib/pack-sections";
import { canFetchPack } from "../lib/pack-target";
import { WE_ARE_TITAN } from "../lib/pictures-art";
import {
	keys,
	useCommand,
	useContent,
	useContentProgress,
} from "../lib/queries";
import type { PackView } from "../lib/types";
import { useViewMode, type ViewMode } from "../lib/view-mode";
import { DownloadPage } from "./pack";
import "../components/downloads.css";
import "../components/downloads-items.css";
import "../components/downloads-pack.css";

const PICTURES = "Pictures and brand";

/** A section's bulk button, or the green tick when there is nothing to get. */
function BulkAction({
	onGet,
	packs,
	taken,
	tf2Found,
	title,
}: {
	onGet: (keys: string[]) => void;
	packs: PackView[];
	/** Packs that already run or wait. */
	taken: string[];
	tf2Found: boolean;
	title: string;
}) {
	if (packs.every((p) => p.status === "installed" && !taken.includes(p.key))) {
		return <AllInstalled />;
	}
	const toGet = packs.filter(
		(p) =>
			p.remote &&
			(p.status === "outdated" || p.status === "not_installed") &&
			!taken.includes(p.key)
	);
	if (toGet.length === 0) {
		return null;
	}
	const fetchable = toGet.filter((p) => canFetchPack(p, tf2Found));
	const label = bulkLabel(toGet);
	return (
		<DlButton
			disabled={fetchable.length === 0}
			icon={label.startsWith("Update") ? <RefreshCwIcon /> : <DownloadIcon />}
			label={label}
			name={`${title}: ${label}`}
			onClick={() => onGet(fetchable.map((p) => p.key))}
		/>
	);
}

const figures = (packs: PackView[]) =>
	`${formatNumber(packs.length)} pack${packs.length === 1 ? "" : "s"} · ${sizeText(
		packs.reduce((sum, p) => sum + packSize(p), 0)
	)}`;

/** HUDs and mods, then pictures: the items that open in the browser. */
function ExtraSection({
	extras,
	onOpen,
	title,
	view,
}: {
	extras: Extra[];
	onOpen: (key: string) => void;
	title: string;
	view: ViewMode;
}) {
	return extras.length > 0 ? (
		<DownloadsSection
			blurb={`${extras.length === 1 ? "It opens" : "They open"} in your browser · ${extras.length} item${extras.length === 1 ? "" : "s"}`}
			title={title}
			view={view}
		>
			{extras.map((extra) => (
				<ExtraItem extra={extra} key={extra.id} onOpen={onOpen} view={view} />
			))}
		</DownloadsSection>
	) : null;
}

function Notices({
	offlineReason,
	onRetry,
	tf2Found,
}: {
	offlineReason: string | null | undefined;
	onRetry: () => void;
	tf2Found: boolean;
}) {
	return (
		<>
			{offlineReason ? (
				<Alert className="mb-4 rounded-2xl border-0 bg-card" role="alert">
					<WifiOffIcon />
					<AlertTitle>Can't reach Titan</AlertTitle>
					<AlertDescription>
						<p>{offlineReason}</p>
						<DlButton
							icon={<RefreshCwIcon />}
							label="Try again"
							onClick={onRetry}
						/>
					</AlertDescription>
				</Alert>
			) : null}
			{tf2Found ? null : (
				<Alert
					className="mb-4 rounded-2xl border-0 bg-card"
					role="alert"
					variant="destructive"
				>
					<AlertTitle>TF2 not found</AlertTitle>
					<AlertDescription>
						Set your Team Fortress 2 folder in Settings to install content.
					</AlertDescription>
				</Alert>
			)}
		</>
	);
}

export function ContentPage({
	item,
	onGo,
}: {
	/** The download whose own page is open, from the address. */
	item: string | null;
	onGo: (id: string) => void;
}) {
	const content = useContent();
	const progress = useContentProgress();
	const queue = useInstalls();
	const cancelAll = useCommand("cancel_all_content_operations", [keys.content]);
	const [view, setView] = useViewMode();
	const [search, setSearch] = useState("");
	const { data } = content;
	const tf2Found = data?.tf2Found ?? false;
	const packs = data?.packs ?? [];
	const running = packs.filter((p) => isPackRunning(p, progress[p.key]));
	const waiting = packs.filter(
		(p) => queue.queued.includes(p.key) && !running.includes(p)
	);
	const taken = [...running, ...waiting];

	// Opened from this list: the page's back link is the browser's Back.
	const fromList = useRef<boolean>(false);
	const open = (key: string) => {
		fromList.current = item === null || fromList.current;
		onGo(`downloads/${key}`);
	};
	const back = () => {
		if (fromList.current && item) {
			fromList.current = false;
			goBack();
		} else {
			onGo("downloads");
		}
	};

	const found = packs.filter((p) => matchesSearch(p, search));
	const extras = EXTRAS.filter(
		(extra) =>
			matchesSearch(extra, search) &&
			// The same pictures, as a pack the launcher installs itself.
			!(extra.id === "image-pack" && packs.some((p) => p.key === WE_ARE_TITAN))
	);
	const mods = extras.filter((extra) => extra.kind === "mods");
	const pictures = extras.filter((extra) => extra.kind === "pictures");
	const sections = groupPacks(found);
	const picturePacks = sections.some((s) => s.id === "pictures");
	const nothing = search.trim() && found.length + extras.length === 0;

	const packSections = (pictureOnes: boolean) =>
		sections
			.filter((section) => (section.id === "pictures") === pictureOnes)
			.map((section) => (
				<DownloadsSection
					action={
						<BulkAction
							onGet={queue.enqueue}
							packs={section.packs}
							taken={taken.map((p) => p.key)}
							tf2Found={tf2Found}
							title={section.title}
						/>
					}
					big={section.id === "titan"}
					blurb={`${section.blurb} · ${figures(section.packs)}`}
					key={section.id}
					title={section.title}
					view={view}
				>
					{section.packs.map((pack) => (
						<PackRow
							big={section.id === "titan"}
							key={pack.key}
							onOpen={open}
							pack={pack}
							progress={progress[pack.key]}
							tf2Found={tf2Found}
							view={view}
						/>
					))}
					{pictureOnes
						? pictures.map((extra) => (
								<ExtraItem
									extra={extra}
									key={extra.id}
									onOpen={open}
									view={view}
								/>
							))
						: null}
				</DownloadsSection>
			));

	return (
		<>
			{item ? (
				<DownloadPage
					item={item}
					loading={content.isPending}
					onBack={back}
					onOpen={open}
					packs={packs}
					progress={progress}
					tf2Found={tf2Found}
				/>
			) : null}
			<PageBody className={cn("dl-page pt-6", item && "hidden")}>
				<DownloadsTop
					onSearch={setSearch}
					onView={setView}
					search={search}
					view={view}
				/>
				<Activity
					onStop={() => {
						// The queue first, so nothing new starts, then what runs.
						queue.drop();
						cancelAll.mutate(undefined);
					}}
					packs={taken}
					progress={progress}
				/>
				{data ? (
					<Notices
						offlineReason={data.offlineReason}
						onRetry={() => content.refetch()}
						tf2Found={data.tf2Found}
					/>
				) : null}
				{content.isPending ? (
					<div className="dl-grid mb-10" data-big="">
						<Skeleton className="aspect-[16/12] rounded-[20px]" />
						<Skeleton className="aspect-[16/12] rounded-[20px]" />
					</div>
				) : null}
				{packSections(false)}
				{data && packs.length === 0 && !data.offlineReason ? (
					<p className="dl-empty mb-10">{NO_PACKS}</p>
				) : null}
				<ExtraSection
					extras={mods}
					onOpen={open}
					title="HUDs and mods"
					view={view}
				/>
				{packSections(true)}
				{picturePacks ? null : (
					<ExtraSection
						extras={pictures}
						onOpen={open}
						title={PICTURES}
						view={view}
					/>
				)}
				{nothing ? (
					<p className="dl-empty">Nothing here is called "{search.trim()}".</p>
				) : null}
			</PageBody>
		</>
	);
}
