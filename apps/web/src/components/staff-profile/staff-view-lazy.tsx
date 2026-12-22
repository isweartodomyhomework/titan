"use client";

// The Staff view of a staff profile (#1333) is its own chunk (next/dynamic):
// its charts bring recharts, which only staff opening the Staff view need, so
// it stays out of the profile's first load (scripts/webperf/bundle-budget.ts).

import { Skeleton } from "@hype/ui/components/skeleton";
import dynamic from "next/dynamic";

export const StaffViewLazy = dynamic(
	() => import("./staff-view").then((m) => m.StaffView),
	{ loading: () => <Skeleton className="h-72 rounded-xl" /> }
);
