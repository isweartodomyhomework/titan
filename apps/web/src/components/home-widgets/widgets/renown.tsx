"use client";

import { CrownIcon } from "lucide-react";

import { RenownPromoCard } from "@/components/admin/renown-promo-card";
import { useSiteAlertsQuery } from "@/components/admin/site-alerts-query";
import { HOME_WIDGET_TITLES } from "@/lib/home-widgets";

import { WidgetCard, WidgetEmpty, WidgetLoading } from "../widget-card";

/**
 * The Renown promotion (#536) as a widget the player chose: the same card
 * and the same staff switch (GET /api/admin/alerts, `promos.renown`) as the
 * announcement rail, without its Dismiss (hiding the widget is the way to
 * put it away).
 */
export function RenownWidget() {
	const { data, isError } = useSiteAlertsQuery();
	if (data?.promos?.renown?.enabled) {
		return <RenownPromoCard />;
	}
	return (
		<WidgetCard title={HOME_WIDGET_TITLES.renown}>
			{data || isError ? (
				<WidgetEmpty icon={CrownIcon}>No Renown news right now.</WidgetEmpty>
			) : (
				<WidgetLoading rows={1} />
			)}
		</WidgetCard>
	);
}
