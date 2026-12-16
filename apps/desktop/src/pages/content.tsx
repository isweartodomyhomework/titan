import { Alert, AlertDescription, AlertTitle } from "@hype/ui/components/alert";
import { Button } from "@hype/ui/components/button";
import { Progress } from "@hype/ui/components/progress";
import { Skeleton } from "@hype/ui/components/skeleton";
import {
	DownloadIcon,
	LayoutGridIcon,
	ListIcon,
	RefreshCwIcon,
	WifiOffIcon,
	XIcon,
} from "lucide-react";
import { useCallback } from "react";

import { ExtrasSection } from "../components/extras-section";
import { TitanMark } from "../components/logo";
import { isPackRunning, PackRow } from "../components/pack-row";
import { PageBody } from "../components/page";
import { contentHeroCopy, NO_PACKS } from "../lib/empty-states";
import { formatBytes, formatNumber } from "../lib/format";
import { useInstallQueue } from "../lib/install-queue";
import { movedNote } from "../lib/moved-packs";
import { bulkLabel, groupPacks } from "../lib/pack-sections";
import {
	isActivePhase,
	keys,
	useCommand,
	useContent,
	useContentProgress,
} from "../lib/queries";
import { errorCode } from "../lib/tauri";
import type { PackView, ProgressEvent } from "../lib/types";
import { useViewMode, type ViewMode } from "../lib/view-mode";

type ProgressMap = Partial<Record<string, ProgressEvent>>;

/** Cards as many abreast as fit; list rows sit two abreast on wide windows. */
const GRID: Record<ViewMode, string> = {
	grid: "grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3",
	list: "grid @6xl:grid-cols-2 items-start gap-3",
};

const VIEWS = [
	{ icon: LayoutGridIcon, label: "Grid view", mode: "grid" },
	{ icon: ListIcon, label: "List view", mode: "list" },
] as const;

function ViewSwitch({
	onChange,
	view,
}: {
	onChange: (mode: ViewMode) => void;
	view: ViewMode;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a pair of toggle buttons, not a form fieldset
		<div aria-label="View" className="ml-auto flex gap-1" role="group">
			{VIEWS.map(({ icon: Icon, label, mode }) => (
				<Button
					aria-label={label}
					aria-pressed={view === mode}
					key={mode}
					onClick={() => onChange(mode)}
					size="icon-sm"
					title={label}
					variant={view === mode ? "secondary" : "ghost"}
				>
					<Icon />
				</Button>
			))}
		</div>
	);
}

/** Packs with something to download that are not already being installed. */
const packsToGet = (packs: PackView[], progress: ProgressMap) =>
	packs.filter(
		(p) =>
			p.remote &&
			(p.status === "outdated" || p.status === "not_installed") &&
			!isPackRunning(p, progress[p.key])
	);

/** One section (Titan, Game modes, Maps): heading, count, bulk actions, packs. */
function PackSection({
	busy,
	onCancel,
	onGetAll,
	packs,
	progress,
	queued,
	tf2Found,
	title,
	view,
}: {
	busy: boolean;
	onCancel: (keys: string[]) => void;
	onGetAll: (keys: string[]) => void;
	packs: PackView[];
	progress: ProgressMap;
	queued: string[];
	tf2Found: boolean;
	title: string;
	view: ViewMode;
}) {
	const toGet = packsToGet(packs, progress);
	const packKeys = packs.map((p) => p.key);
	const running = packs.some(
		(p) => isPackRunning(p, progress[p.key]) || queued.includes(p.key)
	);
	const label = bulkLabel(toGet);
	return (
		<section aria-label={title} className="space-y-3">
			<div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-1 pt-2">
				<h2 className="font-semibold text-muted-foreground text-xs uppercase tracking-[0.14em]">
					{title}
					<span className="ml-2 font-mono tabular-nums">
						{formatNumber(packs.length)}
					</span>
				</h2>
				<div className="ml-auto flex gap-2">
					{running ? (
						<Button
							aria-label={`${title}: cancel all`}
							onClick={() => onCancel(packKeys)}
							size="sm"
							variant="outline"
						>
							<XIcon data-icon="inline-start" />
							Cancel all
						</Button>
					) : null}
					{toGet.length > 0 ? (
						<Button
							aria-label={`${title}: ${label}`}
							className="rounded-full"
							disabled={!tf2Found || busy}
							onClick={() => onGetAll(toGet.map((p) => p.key))}
							size="sm"
							variant="secondary"
						>
							<DownloadIcon data-icon="inline-start" />
							{label}
						</Button>
					) : null}
				</div>
			</div>
			<div className={GRID[view]}>
				{packs.map((pack) => (
					<PackRow
						key={pack.key}
						pack={pack}
						progress={progress[pack.key]}
						tf2Found={tf2Found}
						view={view}
					/>
				))}
			</div>
		</section>
	);
}

/** The three hero figures. */
function HeroFigures({ figures }: { figures: [string, string][] }) {
	return (
		<dl className="mt-7 flex flex-wrap gap-x-10 gap-y-4">
			{figures.map(([label, value]) => (
				<div className="flex flex-col-reverse" key={label}>
					<dt className="mt-1.5 font-semibold text-[11px] uppercase tracking-[0.08em]">
						{label}
					</dt>
					<dd className="ln-figure font-display font-extrabold text-[1.75rem]">
						{value}
					</dd>
				</div>
			))}
		</dl>
	);
}

export function ContentPage() {
	const content = useContent();
	const progress = useContentProgress();
	// BUSY: the pack was started elsewhere (auto-update, its own row) after
	// this list was computed; it is already being installed.
	const install = useCommand("install_content_pack", [keys.content], {
		quiet: (error) => errorCode(error) === "BUSY",
		success: (r) => movedNote(r.moved) ?? null,
	});
	const cancelOne = useCommand("cancel_content_operation", [keys.content]);
	const cancelAll = useCommand("cancel_all_content_operations", [keys.content]);
	const { mutateAsync } = install;
	const queue = useInstallQueue(
		useCallback((key: string) => mutateAsync({ key }), [mutateAsync])
	);
	const [view, setView] = useViewMode();
	const { data } = content;
	const tf2Found = data?.tf2Found ?? false;
	const packs = data?.packs ?? [];
	const anyRunning =
		install.isPending ||
		queue.queued.length > 0 ||
		packs.some((p) => isPackRunning(p, progress[p.key]));
	const outdated = packsToGet(packs, progress);
	const installedSize = packs.reduce((s, p) => s + (p.local?.size ?? 0), 0);

	const updateAll = () => queue.enqueue(outdated.map((p) => p.key));
	// The queue first, so nothing new starts, then whatever is running.
	const stopAll = () => {
		queue.drop();
		cancelAll.mutate(undefined);
	};
	const stopSection = (sectionKeys: string[]) => {
		queue.drop(sectionKeys);
		for (const pack of packs) {
			if (
				sectionKeys.includes(pack.key) &&
				isPackRunning(pack, progress[pack.key])
			) {
				cancelOne.mutate({ key: pack.key });
			}
		}
	};

	const freeSpace =
		typeof data?.freeSpace === "number" ? formatBytes(data.freeSpace) : "-";
	const active = Object.values(progress).filter(
		(event): event is ProgressEvent =>
			Boolean(event) && isActivePhase(event?.phase)
	);
	const bytesTotal = active.reduce((sum, e) => sum + e.bytesTotal, 0);
	const bytesDone = active.reduce((sum, e) => sum + e.bytesDone, 0);
	const updates = outdated.filter((p) => p.status === "outdated").length;

	const { blurb, headline } = contentHeroCopy({
		hasData: Boolean(data),
		offline: Boolean(data?.offlineReason),
		packs: data?.packs.length ?? 0,
		running: anyRunning,
		toGet: outdated.length,
		tf2Found,
		updates,
	});

	return (
		<PageBody className="space-y-4 pt-6">
			<section className="ln-hero rounded-3xl px-7 pt-6 pb-7">
				<TitanMark className="ln-hero-mark" />
				<h1 className="font-semibold text-xs uppercase tracking-[0.14em]">
					Downloads
				</h1>
				<p className="mt-3 font-display font-extrabold text-[2.75rem] uppercase leading-[0.95] tracking-tight">
					{headline}
				</p>
				<p className="mt-3 max-w-md text-[15px] leading-snug">{blurb}</p>
				{anyRunning && bytesTotal > 0 ? (
					<div className="mt-5 max-w-md space-y-1.5">
						<Progress
							aria-label="All downloads"
							value={(bytesDone / bytesTotal) * 100}
						/>
						<p className="font-mono font-semibold text-xs tabular-nums">
							{formatBytes(bytesDone)} of {formatBytes(bytesTotal)}
						</p>
					</div>
				) : null}
				<div className="mt-6 flex flex-wrap items-center gap-2">
					<Button
						className="h-10 rounded-full bg-brand-foreground px-5 text-brand hover:bg-brand-foreground/90"
						disabled={!tf2Found || outdated.length === 0 || anyRunning}
						onClick={updateAll}
					>
						<DownloadIcon data-icon="inline-start" />
						Install all ({outdated.length})
					</Button>
					{anyRunning ? (
						<Button
							className="h-10 rounded-full border-2 border-brand-foreground bg-transparent px-5 text-brand-foreground hover:bg-brand-foreground/10"
							onClick={stopAll}
							variant="outline"
						>
							<XIcon data-icon="inline-start" />
							Cancel all
						</Button>
					) : null}
					<Button
						className="h-10 rounded-full border-2 border-brand-foreground bg-transparent px-5 text-brand-foreground hover:bg-brand-foreground/10"
						onClick={() => content.refetch()}
						variant="outline"
					>
						<RefreshCwIcon data-icon="inline-start" />
						Refresh
					</Button>
				</div>
				<HeroFigures
					figures={[
						["Packs", data ? formatNumber(data.packs.length) : "-"],
						["Installed", formatBytes(installedSize)],
						["Free space", freeSpace],
					]}
				/>
			</section>
			{data?.offlineReason ? (
				<Alert role="alert">
					<WifiOffIcon />
					<AlertTitle>Can't reach Titan</AlertTitle>
					<AlertDescription>{data.offlineReason}</AlertDescription>
				</Alert>
			) : null}
			{data && !data.tf2Found ? (
				<Alert role="alert" variant="destructive">
					<AlertTitle>TF2 not found</AlertTitle>
					<AlertDescription>
						Set your Team Fortress 2 folder in Settings to install content.
					</AlertDescription>
				</Alert>
			) : null}
			<div className="flex px-1">
				<ViewSwitch onChange={setView} view={view} />
			</div>
			{content.isPending ? (
				<div className={GRID[view]}>
					<Skeleton className="h-28" />
					<Skeleton className="h-28" />
				</div>
			) : (
				groupPacks(packs).map((section) => (
					<PackSection
						busy={anyRunning}
						key={section.id}
						onCancel={stopSection}
						onGetAll={queue.enqueue}
						packs={section.packs}
						progress={progress}
						queued={queue.queued}
						tf2Found={tf2Found}
						title={section.title}
						view={view}
					/>
				))
			)}
			{data && data.packs.length === 0 && !data.offlineReason ? (
				<p className="rounded-2xl bg-card py-10 text-center text-muted-foreground text-sm">
					{NO_PACKS}
				</p>
			) : null}
			<ExtrasSection gridClass={GRID[view]} view={view} />
		</PageBody>
	);
}
