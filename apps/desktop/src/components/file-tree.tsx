// A list of files as a branch tree, one branch per folder, with its search box:
// a download's page (pack-files.tsx) and the rows of the Installations page.
import { Skeleton } from "@hype/ui/components/skeleton";
import { RefreshCwIcon, SearchIcon } from "lucide-react";
import { useMemo, useState } from "react";

import {
	type FileFolder,
	fileCount,
	fileFolders,
	openFirst,
	type PackFile,
} from "../lib/files-tree";
import { formatNumber } from "../lib/format";
import { sizeText } from "../lib/pack-look";
import { errorMessage } from "../lib/tauri";
import { BranchedMenu, type BranchedMenuSection } from "./branched-menu";
import { DlButton } from "./download-item";

import "./downloads.css";
import "./file-tree.css";

/** Folders drawn at first, and added by Show more. */
const FOLDERS = 60;
/** Folders open at first, while they show no more files than this. */
const OPEN_ROWS = 12;
const OPEN_ROWS_FOUND = 80;

/** An empty file is 0 KB here, next to sizes in KB. */
const fileSize = (bytes: number) => (bytes > 0 ? sizeText(bytes) : "0 KB");

const sectionOf = (folder: FileFolder, root: string): BranchedMenuSection => ({
	children: [
		...folder.files.map((file) => ({
			label: file.name,
			meta: fileSize(file.size),
			title: file.path,
			value: file.path,
		})),
		...(folder.more > 0
			? [
					{
						label: `and ${fileCount(folder.more)} more. Search finds them.`,
						value: "/more",
					},
				]
			: []),
	],
	key: folder.path || "/",
	label: folder.path || root,
	meta: `${fileCount(folder.total)} · ${fileSize(folder.size)}`,
	title: folder.path || root,
});

interface TreeLook {
	/** What a screen reader calls the tree. */
	label: string;
	/** Told which folders are open, to bring them back through `startOpen`. */
	onOpenChange?: (open: ReadonlySet<string>) => void;
	/** The name of the top folder, for the files right in it. */
	root: string;
	startOpen?: ReadonlySet<string>;
}

function Branches({
	folders,
	label,
	onOpenChange,
	root,
	searching,
	startOpen,
}: TreeLook & { folders: FileFolder[]; searching: boolean }) {
	const [shown, setShown] = useState(FOLDERS);
	const sections = useMemo(
		() => folders.slice(0, shown).map((folder) => sectionOf(folder, root)),
		[folders, root, shown]
	);
	const left = folders.length - sections.length;
	return (
		<>
			<BranchedMenu
				aria-label={label}
				defaultOpen={openFirst(
					folders.slice(0, shown),
					searching ? OPEN_ROWS_FOUND : OPEN_ROWS
				)}
				lazy
				// What a search opens is not the player's own choice.
				onOpenChange={searching ? undefined : onOpenChange}
				sections={sections}
				startOpen={searching ? undefined : startOpen}
			/>
			{left > 0 ? (
				<DlButton
					icon={null}
					label={`Show more folders (${formatNumber(left)})`}
					onClick={() => setShown(shown + FOLDERS)}
				/>
			) : null}
		</>
	);
}

export function FileTree({
	error,
	files,
	onRetry,
	query,
	...look
}: TreeLook & {
	error: unknown;
	/** Not set while they load. */
	files: readonly PackFile[] | undefined;
	onRetry: () => void;
	query: string;
}) {
	const folders = useMemo(
		() => fileFolders(files ?? [], query),
		[files, query]
	);
	if (error) {
		return (
			<div className="file-tree" role="alert">
				<p>Couldn't list the files. {errorMessage(error)}</p>
				<DlButton
					icon={<RefreshCwIcon />}
					label="Try again"
					onClick={() => onRetry()}
				/>
			</div>
		);
	}
	if (!files) {
		return <Skeleton className="h-28 rounded-2xl" />;
	}
	return (
		<div className="file-tree">
			{folders.length > 0 ? (
				<Branches
					{...look}
					folders={folders}
					key={query}
					searching={query !== ""}
				/>
			) : (
				<p>{query ? `No file matches "${query}".` : "No files."}</p>
			)}
		</div>
	);
}

export function FileSearch({
	label = "Search files",
	onChange,
	value,
}: {
	/** What a screen reader hears, where a page has more than one. */
	label?: string;
	onChange: (value: string) => void;
	value: string;
}) {
	return (
		<label className="dl-search file-search">
			<SearchIcon aria-hidden="true" />
			<input
				aria-label={label}
				onChange={(event) => onChange(event.target.value)}
				placeholder="Search files"
				type="search"
				value={value}
			/>
		</label>
	);
}
