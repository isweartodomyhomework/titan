"use client";

import type { ReactNode } from "react";

import type { HomeWidgetId } from "@/lib/home-widgets";

import { useHomeWidgets } from "./home-widgets-provider";

/**
 * A widget's short copy in the page flow below `xl` (the legend hunt, the
 * advent calendar and Secret Santa rows above the feed): it goes away when
 * the player hid that widget, like the widget itself.
 */
export function IfWidgetShown({
	children,
	id,
}: {
	children: ReactNode;
	id: HomeWidgetId;
}) {
	const { hidden } = useHomeWidgets();
	return hidden.includes(id) ? null : children;
}
