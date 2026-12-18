"use client";

// The two preview actions of the shop dialog and the inventory inspect
// window: Preview shows the item's preview in place of its picture (only for
// items that get one, itemPreviewKind), and Copy command copies the in-game
// `/preview` command, for items the server can preview in game.
import { Button } from "@hype/ui/components/button";
import { CopyIcon, EyeIcon, ImageIcon } from "lucide-react";

import { toast } from "@/lib/toast";

/** Shows the preview, or the picture again. */
export function PreviewToggle({
	open,
	onToggle,
}: {
	open: boolean;
	onToggle: () => void;
}) {
	return (
		<Button
			aria-pressed={open}
			onClick={onToggle}
			size="sm"
			variant={open ? "secondary" : "outline"}
		>
			{open ? <ImageIcon /> : <EyeIcon />}
			{open ? "Picture" : "Preview"}
		</Button>
	);
}

/** Copies the in-game preview command (a secondary action). */
export function CopyCommandButton({ command }: { command: string }) {
	const copy = async () => {
		try {
			await navigator.clipboard.writeText(command);
			toast.success("Copied. Paste it into the chat of any titan.tf server", {
				description: command,
			});
		} catch {
			toast.error("Could not access the clipboard", { description: command });
		}
	};
	return (
		<Button
			onClick={copy}
			size="sm"
			title="Preview it in game: paste the command into the chat of any titan.tf server"
			variant="ghost"
		>
			<CopyIcon />
			Copy command
		</Button>
	);
}
