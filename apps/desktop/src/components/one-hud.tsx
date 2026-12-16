// TF2 uses one HUD, and one upgrade station, at a time. Before one is
// installed or turned on, this asks to turn the other one off.
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";

import { isMod } from "../lib/mods";
import { keys } from "../lib/queries";
import { call, errorMessage } from "../lib/tauri";
import type { PackView } from "../lib/types";
import { ConfirmAction } from "./confirm-action";

type Verb = "install" | "turn on";

interface Question {
	/** The `tf/custom` entries to turn off. */
	others: string[];
	run: () => void;
	verb: Verb;
}

/** `named` puts the entries' names in words. */
export function useOneHud(
	{ key, name }: PackView,
	named: (entries: string[]) => string
) {
	const client = useQueryClient();
	const [question, setQuestion] = useState<Question | null>(null);
	const [open, setOpen] = useState(false);

	const turnOn = useMutation({
		mutationFn: async (others: string[]) => {
			for (const other of others) {
				// biome-ignore lint/performance/noAwaitInLoops: off first, one by one
				await call("set_custom_entry_enabled", { enabled: false, name: other });
			}
			await call("set_custom_entry_enabled", {
				enabled: true,
				name: `titan-${key}`,
			});
		},
		onError: (error) => toast.error(errorMessage(error)),
		onSettled: () =>
			Promise.all(
				[keys.content, keys.custom].map((queryKey) =>
					client.invalidateQueries({ queryKey })
				)
			),
		onSuccess: (_, others) =>
			toast.success(
				others.length > 0
					? `${name} is on. Turned off: ${named(others)}.`
					: `${name} is on.`
			),
	});

	const ask = async (verb: Verb, run: (others: string[]) => void) => {
		// The install itself checks again, and says what went wrong.
		const others = isMod(key)
			? await call("list_mod_conflicts", { key }).catch(() => [])
			: [];
		if (others.length > 0) {
			setQuestion({ others, run: () => run(others), verb });
			setOpen(true);
		} else {
			run([]);
		}
	};

	return {
		ask,
		dialog: question ? (
			<AlertDialog onOpenChange={setOpen} open={open}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>
							Turn off {named(question.others)}?
						</AlertDialogTitle>
						<AlertDialogDescription>
							{name} replaces the same part of TF2, and TF2 uses one at a time.
							Nothing is deleted. You can turn it back on any time.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Cancel</AlertDialogCancel>
						<ConfirmAction onClick={question.run}>
							Turn off and {question.verb}
						</ConfirmAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		) : null,
		turnOn: () => ask("turn on", (others) => turnOn.mutate(others)),
		turningOn: turnOn.isPending,
	};
}
