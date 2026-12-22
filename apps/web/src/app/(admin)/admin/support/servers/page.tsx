import type { PageResult } from "@hype/contracts/pagination";
import type { Metadata } from "next";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import {
	AdminServerList,
	type AdminServerRow,
} from "@/components/support/admin-server-list";
import { pageParam } from "@/components/support/page-links";
import { load } from "@/components/support/server-api";
import { StaffDenied } from "@/components/support/staff-denied";

export const metadata: Metadata = { title: "Sponsored Servers" };

const LIMIT = 50;

export default async function AdminServersPage({
	searchParams,
}: {
	searchParams: Promise<{ page?: string }>;
}) {
	const page = pageParam((await searchParams).page);
	const res = await load<PageResult<AdminServerRow>>(
		"/api/support/admin/startups/orders",
		{ limit: LIMIT, page }
	);
	return (
		<PageContainer>
			<PageHeader
				description="Every sponsored server order (site owner only)."
				title="Sponsored Servers"
			/>
			{res.ok && res.data.items.length === 0 ? (
				<p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground text-sm">
					There are no sponsored server orders yet.
				</p>
			) : null}
			{res.ok && res.data.items.length > 0 ? (
				<AdminServerList first={res.data} limit={LIMIT} />
			) : null}
			{res.ok ? null : <StaffDenied status={res.status} />}
		</PageContainer>
	);
}
