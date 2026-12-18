"use client";

import { DropdownMenuItem } from "@hype/ui/components/dropdown-menu";
import { ClapperboardIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { STUDIO_HREF } from "@/config/account-menu";

import { NewBadge } from "./new-badge";

const HREF = STUDIO_HREF as Route;

/**
 * Studio's row in the account menu (desktop dropdown), out of the rail since
 * #742. Signed out it is the first row of "Explore". The menu's own row and
 * tile classes come in (account-links.tsx), as ThemeSubmenu takes them.
 */
export function StudioMenuItem({
	rowClassName,
	tileClassName,
}: {
	rowClassName: string;
	tileClassName: string;
}) {
	const router = useRouter();
	return (
		<DropdownMenuItem
			className={rowClassName}
			onClick={() => router.push(HREF)}
		>
			<span className={tileClassName}>
				<ClapperboardIcon aria-hidden="true" />
			</span>
			Studio
			<NewBadge className="ml-auto" id="studio" />
		</DropdownMenuItem>
	);
}

/** Phone: Studio's row in the account sheet and in "Explore". */
export function StudioSheetLink({
	className,
	onNavigate,
	tileClassName,
}: {
	className: string;
	onNavigate: () => void;
	tileClassName: string;
}) {
	return (
		<Link className={className} href={HREF} onClick={onNavigate}>
			<span className={tileClassName}>
				<ClapperboardIcon aria-hidden="true" />
			</span>
			<span className="flex-1">Studio</span>
			<NewBadge id="studio" />
		</Link>
	);
}
