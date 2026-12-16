// The "yes" button of a question: does it and closes the question. The shared
// AlertDialogAction is a plain button that leaves the dialog open.
import { AlertDialogCancel } from "@hype/ui/components/alert-dialog";
import type { ComponentProps } from "react";

export function ConfirmAction(props: ComponentProps<typeof AlertDialogCancel>) {
	return (
		<AlertDialogCancel
			data-slot="alert-dialog-action"
			variant="default"
			{...props}
		/>
	);
}
