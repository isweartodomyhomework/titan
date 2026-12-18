"use client";

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

/**
 * ItemPreview for dialogs, loaded when Preview is pressed: the pages that
 * open them (the profile with its inventory) stay within their first-load
 * budget.
 */
export const LazyItemPreview = dynamic(
	() => import("./item-preview").then((m) => m.ItemPreview),
	{
		loading: () => <Skeleton className="mx-auto h-24 w-full rounded-lg" />,
		ssr: false,
	}
);
