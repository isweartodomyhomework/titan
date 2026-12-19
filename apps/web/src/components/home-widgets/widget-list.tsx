"use client";

import { frontLegend } from "@hype/contracts/legends-hunt";
import { createElement } from "react";

import { type HomeWidgetId, panelOrder } from "@/lib/home-widgets";

import { useHomeWidgets } from "./home-widgets-provider";
import { EditWidgetsButton, WidgetEditor } from "./widget-editor";
import { IfWidgetShown } from "./widget-gate";
import { HOME_WIDGET_VIEWS } from "./widget-registry";
import { type WidgetSeed, WidgetSeedProvider } from "./widget-seed";

/**
 * The widgets the player shows, in their order, each loading on its own; or
 * the Customise list while they edit. The right column and the phone drawer
 * both render this, so the order is the same everywhere. `seed`: what the page
 * read on the server (widget-seed.tsx). While a legend is awake (as the page
 * read it), the Boss fight card leads the default order (panelOrder).
 */
export function WidgetList({
	roomy = false,
	seed,
}: {
	roomy?: boolean;
	seed: WidgetSeed;
}) {
	const { editing, layout, shown } = useHomeWidgets();
	if (editing) {
		return <WidgetEditor roomy={roomy} />;
	}
	const awake = seed.hunt ? frontLegend(seed.hunt.legends) !== null : false;
	return (
		<WidgetSeedProvider seed={seed}>
			<div className="space-y-4" data-home-widgets="">
				<EditWidgetsButton />
				{panelOrder(layout, shown, awake).map((id) => {
					const View = HOME_WIDGET_VIEWS[id];
					return <View key={id} />;
				})}
			</div>
		</WidgetSeedProvider>
	);
}

/**
 * One widget in the page flow below `xl` (the home feed on phones and
 * tablets, #861), the same view as the panel's; gone when the player hid it.
 */
export function WidgetInFlow({
	id,
	seed,
}: {
	id: HomeWidgetId;
	seed: WidgetSeed;
}) {
	return (
		<IfWidgetShown id={id}>
			<WidgetSeedProvider seed={seed}>
				{createElement(HOME_WIDGET_VIEWS[id])}
			</WidgetSeedProvider>
		</IfWidgetShown>
	);
}
