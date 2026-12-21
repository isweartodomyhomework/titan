"use client";

import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@hype/ui/components/table";
import type { ReactNode } from "react";

import { Pager } from "@/components/core/pager";

/** A column heading; `numeric` right-aligns it, "" is the actions column. */
export interface AdminColumn {
	label: string;
	numeric?: boolean;
}

/**
 * The table of the admin tabs: headings from `columns`, one row per item (or
 * the `empty` line across every column), then `end` (the list end of an
 * endless list). `page`, `pages` and `onPage` still draw a numbered pager for
 * tabs that have not moved to endless lists yet.
 */
export function AdminTable({
	columns,
	empty,
	rows,
	end,
	page = 1,
	pages = 1,
	onPage,
}: {
	columns: AdminColumn[];
	empty: string;
	end?: ReactNode;
	onPage?: (page: number) => void;
	page?: number;
	pages?: number;
	rows: ReactNode[];
}) {
	return (
		<>
			<Table>
				<TableHeader>
					<TableRow>
						{columns.map((column) => (
							<TableHead
								className={column.numeric ? "text-right" : undefined}
								key={column.label || "actions"}
							>
								{column.label || null}
							</TableHead>
						))}
					</TableRow>
				</TableHeader>
				<TableBody>
					{rows.length ? (
						rows
					) : (
						<TableRow>
							<TableCell
								className="py-8 text-center text-muted-foreground"
								colSpan={columns.length}
							>
								{empty}
							</TableCell>
						</TableRow>
					)}
				</TableBody>
			</Table>
			{end}
			{onPage ? (
				<Pager className="pt-3" onPage={onPage} page={page} pages={pages} />
			) : null}
		</>
	);
}
