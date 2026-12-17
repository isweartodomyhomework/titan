// The Files panel of a download's page: what is installed, or what Install
// would bring, as the same branch tree as on the Installations page.
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useState } from "react";

import { fileCount } from "../lib/files-tree";
import { isPicturesPack } from "../lib/pack-target";
import { keys } from "../lib/queries";
import { call } from "../lib/tauri";
import type { PackView } from "../lib/types";
import { FileSearch, FileTree } from "./file-tree";

const SEPARATORS = /[\\/]/u;

/** Where the files are, or go. */
function place(pack: PackView): string {
	if (isPicturesPack(pack)) {
		return pack.folder ?? "your Pictures folder";
	}
	const root = pack.status === "disabled" ? "custom_disabled" : "custom";
	return `tf/${root}/titan-${pack.key}`;
}

export function PackFiles({ pack }: { pack: PackView }) {
	const { key } = pack;
	// An install or update changes the list.
	const version = pack.local?.treeHash ?? pack.remote?.treeHash ?? "";
	const { data, error, refetch } = useQuery({
		queryFn: () => call("list_pack_files", { key }),
		queryKey: [...keys.files, key, version],
		retry: false,
		staleTime: Number.POSITIVE_INFINITY,
	});
	const [search, setSearch] = useState("");
	const query = useDeferredValue(search.trim());
	const where = place(pack);

	return (
		<section aria-labelledby="dl-files" className="dl-panel dl-files">
			<div className="dl-files-head">
				<div className="dl-grow">
					<h2 id="dl-files">Files</h2>
					<p>
						{data ? `${fileCount(data.length)} ` : ""}
						{pack.local ? "in" : "that go in"} {where}
					</p>
				</div>
				<FileSearch onChange={setSearch} value={search} />
			</div>
			<FileTree
				error={error}
				files={data}
				label="Files"
				onRetry={refetch}
				query={query}
				root={where.split(SEPARATORS).at(-1) ?? where}
			/>
		</section>
	);
}
