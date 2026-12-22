"use client";

import { Label } from "@hype/ui/components/label";
import { Switch } from "@hype/ui/components/switch";
import { useId } from "react";

/**
 * The switch of a player gift (#1061). Off by default; on, the gift never
 * shows on /drops or in the home Drops widget.
 */
export function OffFeedSwitch({
	checked,
	disabled,
	onCheckedChange,
}: {
	checked: boolean;
	disabled?: boolean;
	onCheckedChange: (checked: boolean) => void;
}) {
	const id = useId();
	return (
		<span className="flex items-center gap-2">
			<Switch
				checked={checked}
				disabled={disabled}
				id={id}
				onCheckedChange={(next) => onCheckedChange(next)}
			/>
			<Label htmlFor={id}>Keep this gift off the drops feed</Label>
		</span>
	);
}
