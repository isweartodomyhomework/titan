// The Files panel of a download's page: what is installed, or what Install
// would bring, as the same branch tree as the Custom folder's conflicts.
import { Skeleton } from "@hype/ui/components/skeleton";
import { useQuery } from "@tanstack/react-query";
import { RefreshCwIcon, SearchIcon } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";

import { type FileFolder, fileFolders, openFirst } from "../lib/files-tree";
import { formatNumber } from "../lib/format";
import { sizeText } from "../lib/pack-look";
import { isPicturesPack } from "../lib/pack-target";
import { keys } from "../lib/queries";
import { call, errorMessage } from "../lib/tauri";
import type { PackView } from "../lib/types";
import { BranchedMenu, type BranchedMenuSection } from "./branched-menu";
import { DlButton } from "./download-item";

/** Folders drawn at first, and added by Show more. */
const FOLDERS = 60;
/** Folders open at first, while they show no more files than this. */
const OPEN_ROWS = 12;
const OPEN_ROWS_FOUND = 80;

const SEPARATORS = /[\\/]/u;

/** An empty file is 0 KB here, next to sizes in KB. */
const fileSize = (bytes: number) => (bytes > 0 ? sizeText(bytes) : "0 KB");

const count = (n: number) => `${formatNumber(n)} file${n === 1 ? "" : "s"}`;

/** Where the files are, or go. */
function place(pack: PackView): string {
	if (isPicturesPack(pack)) {
		return pack.folder ?? "your Pictures folder";
	}
	const root = pack.status === "disabled" ? "custom_disabled" : "custom";
	return `tf/${root}/titan-${pack.key}`;
}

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
						label: `and ${count(folder.more)} more. Search finds them.`,
						value: "/more",
					},
				]
			: []),
	],
	key: folder.path || "/",
	label: folder.path || root,
	meta: `${count(folder.total)} · ${fileSize(folder.size)}`,
	title: folder.path || root,
});

function Tree({
	folders,
	root,
	searching,
}: {
	folders: FileFolder[];
	root: string;
	searching: boolean;
}) {
	const [shown, setShown] = useState(FOLDERS);
	const sections = useMemo(
		() => folders.slice(0, shown).map((folder) => sectionOf(folder, root)),
		[folders, root, shown]
	);
	const left = folders.length - sections.length;
	return (
		<>
			<BranchedMenu
				aria-label="Files"
				defaultOpen={openFirst(
					folders.slice(0, shown),
					searching ? OPEN_ROWS_FOUND : OPEN_ROWS
				)}
				lazy
				sections={sections}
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

export function PackFiles({ pack }: { pack: PackView }) {
	const { key } = pack;
	// An install or update changes the list.
	const version = pack.local?.treeHash ?? pack.remote?.treeHash ?? "";
	const { data, error, isPending, refetch } = useQuery({
		queryFn: () => call("list_pack_files", { key }),
		queryKey: [...keys.files, key, version],
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
	});
	const [search, setSearch] = useState("");
	const query = useDeferredValue(search.trim());
	const folders = useMemo(() => fileFolders(data ?? [], query), [data, query]);
	const where = place(pack);

	let body = (
		<Tree
			folders={folders}
			key={query}
			root={where.split(SEPARATORS).at(-1) ?? where}
			searching={query !== ""}
		/>
	);
	if (isPending) {
		body = <Skeleton className="h-28 rounded-2xl" />;
	} else if (error) {
		body = (
			<div className="dl-files-none" role="alert">
				<p>Couldn't list the files. {errorMessage(error)}</p>
				<DlButton
					icon={<RefreshCwIcon />}
					label="Try again"
					onClick={() => refetch()}
				/>
			</div>
		);
	} else if (folders.length === 0) {
		body = <p>{query ? `No file matches "${query}".` : "No files."}</p>;
	}

	return (
		<section aria-labelledby="dl-files" className="dl-panel dl-files">
			<div className="dl-files-head">
				<div className="dl-grow">
					<h2 id="dl-files">Files</h2>
					<p>
						{data ? `${count(data.length)} ` : ""}
						{pack.local ? "in" : "that go in"} {where}
					</p>
				</div>
				<label className="dl-search">
					<SearchIcon aria-hidden="true" />
					<input
						aria-label="Search files"
						onChange={(event) => setSearch(event.target.value)}
						placeholder="Search files"
						type="search"
						value={search}
					/>
				</label>
			</div>
			{body}
		</section>
	);
}
