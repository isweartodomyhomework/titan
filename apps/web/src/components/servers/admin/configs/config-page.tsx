"use client";

import { useQuery } from "@tanstack/react-query";

import { PageContainer } from "@/components/site/page-header";

import { LoadError, SkeletonRows } from "../staff-list-parts";
import { BackToConfigs } from "./back-to-configs";
import { ConfigEditor } from "./config-editor";
import { configListQuery, configQuery } from "./config-queries";

/** One config: loads it with the list of packs and servers. */
export function ConfigPage({
	configKey,
	canEdit,
}: {
	configKey: string;
	canEdit: boolean;
}) {
	const config = useQuery(configQuery(configKey));
	const list = useQuery(configListQuery);
	const failed = [config, list].find((q) => q.error && !q.data);
	if (config.data && list.data) {
		return (
			<ConfigEditor canEdit={canEdit} config={config.data} list={list.data} />
		);
	}
	return (
		<PageContainer className="space-y-4">
			<BackToConfigs />
			{failed ? (
				<LoadError
					error={failed.error}
					onRetry={() => failed.refetch()}
					title="Could not load this config"
				/>
			) : (
				<SkeletonRows className="h-24 rounded-xl" count={5} />
			)}
		</PageContainer>
	);
}
