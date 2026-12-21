"use client";

import type { PageResult } from "@hype/contracts/pagination";
import { searchWords } from "@hype/contracts/search-words";
import type { InvoiceRow } from "@hype/contracts/support";

import { InfiniteEnd } from "@/components/site/infinite-list";
import { useEndless } from "@/components/site/use-endless";
import { listHref } from "@/lib/search-query";

import { InvoiceTable } from "./invoice-table";

const PATH = "/admin/support/invoices";

/**
 * The staff invoice list (#873): the server renders the first page, the next
 * pages load as the list end nears the screen. Search, order and status stay
 * in the address; the page number does not.
 */
export function AdminInvoiceList({
	first,
	hrefQuery,
	limit,
	q,
	sort,
	status,
}: {
	first: PageResult<InvoiceRow>;
	/** The address's own params, for the next link. */
	hrefQuery: Record<string, string | undefined>;
	limit: number;
	/** The search, trimmed; empty when not searching. */
	q: string;
	sort?: string;
	status?: string;
}) {
	const { items, lastPage, list } = useEndless<InvoiceRow>({
		first,
		key: (i) => i.id,
		path: "/api/support/admin/startups/invoices",
		query: { limit, q: q || undefined, sort, status },
		queryKey: ["support", "invoices", "admin"],
	});
	// A real link to the next page, so "Load more" works before the script.
	const next =
		lastPage && lastPage.page < lastPage.pages
			? listHref(PATH, { ...hrefQuery, page: lastPage.page + 1 })
			: undefined;
	return (
		<>
			<InvoiceTable
				hrefFor={(n) => `${PATH}/${n}`}
				items={items}
				showOwner
				words={searchWords(q)}
			/>
			<InfiniteEnd
				count={items.length}
				nextHref={next}
				noun="invoices"
				query={list}
				skeletonClassName="h-12 rounded-lg"
			/>
		</>
	);
}
