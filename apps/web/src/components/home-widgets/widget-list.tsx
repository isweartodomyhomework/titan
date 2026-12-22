"use client";

import { createElement } from "react";

import type { HomeWidgetId } from "@/lib/home-widgets";

import { useHomeWidgets } from "./home-widgets-provider";
import { EditWidgetsButton, WidgetEditor } from "./widget-editor";
import { IfWidgetShown } from "./widget-gate";
import { HOME_WIDGET_VIEWS } from "./widget-registry";
import { WidgetRoomyProvider } from "./widget-roomy";
import { type WidgetSeed, WidgetSeedProvider } from "./widget-seed";

/**
 * The widgets the player shows, in their order, each loading on its own; or
 * the Customise list while they edit. The right column and the phone drawer
 * both render this, so the order is the same everywhere. `seed`: what the page
 * read on the server (widget-seed.tsx). The default order leads with the
 * event cards, the Legend Hunt first (HOME_EVENT_WIDGETS, #996, #1198).
 */
export function WidgetList({
	roomy = false,
	seed,
}: {
	roomy?: boolean;
	seed: WidgetSeed;
}) {
	const { editing, shown } = useHomeWidgets();
	if (editing) {
		return <WidgetEditor roomy={roomy} />;
	}
	return (
		<WidgetSeedProvider seed={seed}>
			<WidgetRoomyProvider value={roomy}>
				<div className="space-y-4" data-home-widgets="">
					<EditWidgetsButton />
					{shown.map((id) => {
						const View = HOME_WIDGET_VIEWS[id];
						return <View key={id} />;
					})}
				</div>
			</WidgetRoomyProvider>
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
