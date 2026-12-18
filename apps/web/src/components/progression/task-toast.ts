import { toast } from "@/lib/toast";

/** The toast for a collected daily task: the gems it paid, or a new streak. */
export function taskDoneToast(gems: number) {
	toast.success("Task completed", {
		description:
			gems > 0
				? `You collected ${gems} ${gems === 1 ? "gem" : "gems"}.`
				: "Streak started. Come back tomorrow for more gems.",
	});
}
