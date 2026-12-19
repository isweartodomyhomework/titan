"use client";

import { cn } from "@hype/ui/lib/utils";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";

import { SnowCap } from "@/components/seasonal/snow-cap";

/**
 * One widget of the right panel: the look of the panel's blocks
 * (social/home-rail.tsx RailBlock), filled, borderless, a display heading and
 * an optional link on the right.
 */
export function WidgetCard({
	action,
	children,
	className,
	title,
}: {
	action?: ReactNode;
	children: ReactNode;
	className?: string;
	title: ReactNode;
}) {
	return (
		<section className={cn("relative rounded-2xl bg-muted/60 p-4", className)}>
			<SnowCap />
			<div className="mb-3 flex items-baseline justify-between gap-3">
				<h2 className="font-display font-extrabold text-[22px] uppercase leading-none">
					{title}
				</h2>
				{action}
			</div>
			{children}
		</section>
	);
}

/** "All servers →": the widget's own page, in the same tab. */
export function WidgetLink({
	children,
	href,
}: {
	children: ReactNode;
	href: string;
}) {
	return (
		<Link
			className="flex shrink-0 items-center gap-1 font-semibold text-brand-text text-xs hover:underline"
			href={href as Route}
		>
			{children} <ArrowRightIcon aria-hidden="true" className="size-3" />
		</Link>
	);
}

/** What a widget says when it has nothing to show; one plain line. */
export function WidgetEmpty({ children }: { children: ReactNode }) {
	return <p className="text-muted-foreground text-sm">{children}</p>;
}

/** While a widget's data loads: grey bars where its rows go, no words. */
export function WidgetLoading({ rows = 2 }: { rows?: number }) {
	return (
		<div aria-busy="true" className="space-y-2">
			{Array.from({ length: rows }, (_, index) => (
				<div
					className="h-9 animate-pulse rounded-xl bg-foreground/[0.06]"
					// biome-ignore lint/suspicious/noArrayIndexKey: fixed bars
					key={index}
				/>
			))}
		</div>
	);
}

/** A small pill button (Join, Watch, a link to the page). */
export function WidgetButton({
	children,
	external = false,
	href,
	label,
	onClick,
}: {
	children: ReactNode;
	/** steam:// links and other apps: a plain anchor. */
	external?: boolean;
	href: string;
	/** The accessible name when the visible word is short ("Join"). */
	label?: string;
	onClick?: () => void;
}) {
	const className =
		"inline-flex h-7 shrink-0 items-center rounded-full bg-brand px-3 font-semibold text-brand-foreground text-xs outline-none transition-colors hover:bg-brand/90 focus-visible:ring-2 focus-visible:ring-ring";
	return external ? (
		<a aria-label={label} className={className} href={href} onClick={onClick}>
			{children}
		</a>
	) : (
		<Link
			aria-label={label}
			className={className}
			href={href as Route}
			onClick={onClick}
		>
			{children}
		</Link>
	);
}
