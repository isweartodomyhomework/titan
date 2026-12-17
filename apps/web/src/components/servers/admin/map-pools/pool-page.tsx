"use client";

import { useQuery } from "@tanstack/react-query";

import { PageContainer } from "@/components/site/page-header";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { BackToPools } from "./back-to-pools";
import { PoolEditor } from "./pool-editor";
import { poolCatalogQuery, poolListQuery, poolQuery } from "./pool-queries";

/** One map pool: loads it with the map library and the servers. */
export function PoolPage({ id, canEdit }: { id: string; canEdit: boolean }) {
	const pool = useQuery(poolQuery(id));
	const catalog = useQuery(poolCatalogQuery);
	const list = useQuery(poolListQuery);
	const failed = [pool, catalog, list].find((q) => q.error && !q.data);
	if (pool.data && catalog.data && list.data) {
		return (
			<PoolEditor
				canEdit={canEdit}
				catalog={catalog.data}
				list={list.data}
				pool={pool.data}
			/>
		);
	}
	return (
		<PageContainer className="space-y-4">
			<BackToPools />
			{failed ? (
				<LoadError
					error={failed.error}
					onRetry={() => failed.refetch()}
					title="Could not load this map pool"
				/>
			) : (
				<SkeletonRows className="h-24 rounded-xl" count={5} />
			)}
		</PageContainer>
	);
}
