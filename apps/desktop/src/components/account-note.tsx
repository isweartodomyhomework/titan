import { Button } from "@hype/ui/components/button";

/** Whether a setting follows the account or stays on this PC, and the switch. */
export function AccountNote({
	disabled,
	kept,
	label,
	onKeep,
}: {
	disabled: boolean;
	/** Kept on this PC only. */
	kept: boolean;
	/** The setting's name, for screen readers. */
	label: string;
	onKeep: (keep: boolean) => void;
}) {
	const action = kept ? "Use my account's" : "Keep on this PC only";
	return (
		<span className="mt-1 block">
			{kept ? "Kept on this PC only." : "Saved to your titan.tf account."}{" "}
			<Button
				aria-label={`${action}: ${label}`}
				className="h-auto rounded-sm p-0 text-xs underline"
				disabled={disabled}
				onClick={() => onKeep(!kept)}
				variant="link"
			>
				{action}
			</Button>
		</span>
	);
}
