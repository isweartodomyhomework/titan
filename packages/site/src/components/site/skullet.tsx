"use client";

// Every loading state is drawn by Skullet (skullet.lochie.me): it lays the
// real component out unseen and draws a bar for each line of text and a
// block for each picture or control in its place, so nothing moves when the
// content lands. A component drawn from sample data only sets that layout:
// the sample is never shown, and a part inside it asks useIsSample() to skip
// its fetches, renders and pictures.
//
// The engine is a chunk of its own (skullet-engine.tsx), loaded by the first
// skeleton a page draws: a page that draws none never downloads it, and a
// skeleton in the server HTML is already drawn by Skullet's inline script
// before the chunk arrives (the chunk is preloaded and hydrates it after).
// Import skeletons from here, never from `skullet/react`.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import type { ComponentProps, ReactNode } from "react";
import { Suspense, useContext } from "react";
import type { SkeletonBox } from "skullet/react";

import type { LoadingPartProps, SkeletonOfProps } from "./skullet-context";
import { SampleContext, SkulletNonce } from "./skullet-context";

export type { LoadingPartProps, SkeletonOfProps } from "./skullet-context";

/**
 * Spread on an element Skullet should draw as one solid block while it
 * loads, even when it holds children. A spread keeps the linter happy with
 * the library's bare attribute name.
 */
export const SKULLET_BLOCK = { "skullet-block": "" } as const;

/**
 * Skullet's settings for the whole site: the nonce its inline script
 * carries. The theme is a style tag the server writes once (SkulletShell in
 * apps/web, components/site/skullet-shell.tsx).
 */
export function SiteSkullet({
	children,
	nonce,
}: {
	children: ReactNode;
	nonce?: string;
}) {
	return (
		<SkulletNonce.Provider value={nonce}>{children}</SkulletNonce.Provider>
	);
}

/** True inside a skeleton drawn from sample data: fetch, render and load nothing. */
export function useIsSample(): boolean {
	return useContext(SampleContext);
}

const loadEngine = () => import("./skullet-engine");
const EngineSkeletonOf = dynamic(() =>
	loadEngine().then((m) => m.EngineSkeletonOf)
) as <T>(props: SkeletonOfProps<T>) => ReactNode;
const EngineLoadingPart = dynamic(() =>
	loadEngine().then((m) => m.EngineLoadingPart)
);
const EngineLoadingBox = dynamic(() =>
	loadEngine().then((m) => m.EngineLoadingBox)
);

/** Content, or its unseen layout, until the engine's chunk has loaded. */
function Waiting({
	busy,
	children,
	className,
	label,
}: {
	busy: boolean;
	children: ReactNode;
	className?: string;
	label: string;
}) {
	if (!busy) {
		return <div className={className}>{children}</div>;
	}
	return (
		<div aria-busy className={className}>
			<span className="sr-only">{label}</span>
			<div aria-hidden className="invisible" inert>
				{children}
			</div>
		</div>
	);
}

/**
 * Skullet's skeleton over what `children` draws from `data`; while `data` is
 * empty it is measured from `sample`, which is never shown.
 */
export function SkeletonOf<T>(props: SkeletonOfProps<T>) {
	const { children, className, data, error, label, sample } = props;
	const failed = error !== null && error !== undefined;
	const busy = !failed && (data === null || data === undefined);
	let waiting: ReactNode = error;
	if (!failed) {
		waiting = (
			<SampleContext.Provider value={busy}>
				{children(data ?? sample, busy)}
			</SampleContext.Provider>
		);
	}
	return (
		<Suspense
			fallback={
				<Waiting busy={busy} className={className} label={label}>
					{waiting}
				</Waiting>
			}
		>
			<EngineSkeletonOf {...props} />
		</Suspense>
	);
}

/** Skullet's skeleton over `children` while `loading`; its engine loads on first use. */
function EnginePart(props: LoadingPartProps) {
	return (
		<Suspense
			fallback={
				<Waiting
					busy={props.loading}
					className={props.className}
					label={props.label}
				>
					{props.children}
				</Waiting>
			}
		>
			<EngineLoadingPart {...props} />
		</Suspense>
	);
}

let sampleQueries: QueryClient | undefined;

/**
 * The query cache of everything drawn from samples, apart from the site's:
 * a container seeds its query with the sample it was given, and in the real
 * cache the page would read that sample back as data. Nothing in it fetches.
 */
function sampleQueryClient(): QueryClient {
	sampleQueries ??= new QueryClient({
		defaultOptions: {
			mutations: { retry: false },
			queries: {
				enabled: false,
				retry: false,
				staleTime: Number.POSITIVE_INFINITY,
			},
		},
	});
	return sampleQueries;
}

/**
 * A route's loading screen: the real page drawn from layout samples under
 * Skullet's skeleton, so the page lands where its skeleton stood. The
 * samples are never shown, never reach the site's query cache and fetch
 * nothing; a part inside can still ask useIsSample().
 */
export function SampleSkeleton({
	children,
	className,
	id,
	label,
}: {
	children: ReactNode;
	className?: string;
	/** Skullet remembers the measured shape under this key. */
	id: string;
	/** Read to screen readers while loading. */
	label: string;
}) {
	return (
		<EnginePart className={className} id={id} label={label} loading>
			<SampleContext.Provider value={true}>
				<QueryClientProvider client={sampleQueryClient()}>
					{children}
				</QueryClientProvider>
			</SampleContext.Provider>
		</EnginePart>
	);
}

/**
 * One part whose own content is still coming (a picture being drawn, icons
 * being read): Skullet's skeleton over it while `loading`. Inside a sample it
 * is the part itself, which the outer skeleton already measures.
 */
export function LoadingPart(props: LoadingPartProps) {
	const sample = useIsSample();
	if (sample) {
		return <div className={props.className}>{props.children}</div>;
	}
	return <EnginePart {...props} />;
}

/**
 * Skullet's shimmer as a box of its own (its SkeletonBox): over a stage or
 * a picture still being drawn. An empty box of its size until the engine's
 * chunk has loaded.
 */
export function LoadingBox(props: ComponentProps<typeof SkeletonBox>) {
	const { className, height, radius, style, width } = props;
	return (
		<Suspense
			fallback={
				<span
					className={className}
					style={{
						borderRadius: radius,
						display: "inline-block",
						height,
						width,
						...style,
					}}
				/>
			}
		>
			<EngineLoadingBox {...props} />
		</Suspense>
	);
}
