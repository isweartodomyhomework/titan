import { redirect } from "next/navigation";

import {
	staffIdOf,
	teamLevelsHref,
	xpPageOf,
} from "@/components/admin-xp/team-levels-href";

type Param = string | string[] | undefined;

const first = (value: Param): string | undefined =>
	Array.isArray(value) ? value[0] : value;

/**
 * Admin XP (#1164) is Team levels now (#1333), a section of the Team page.
 * Old links land on it, one staff member's history page (`?staff=&page=`)
 * included.
 */
export default async function AdminXpRedirect({
	searchParams,
}: {
	searchParams: Promise<{ page?: Param; staff?: Param }>;
}) {
	const { page, staff } = await searchParams;
	redirect(teamLevelsHref(staffIdOf(first(staff)), xpPageOf(first(page))));
}
