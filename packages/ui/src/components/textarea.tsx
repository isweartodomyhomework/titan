"use client";

import { cn } from "cn";
import type * as React from "react";

import { useSteadyValue } from "../hooks/use-steady-value";

function Textarea({
	className,
	defaultValue,
	onChange,
	ref,
	value,
	...props
}: React.ComponentProps<"textarea">) {
	// A typed value is never written back under the caret (#988).
	const steady = useSteadyValue<HTMLTextAreaElement>({
		defaultValue,
		onChange,
		ref,
		value,
	});
	// A field, not a list: its text never fades at the edges, even when a
	// caller makes it scroll with an overflow class (scroll-fade.css).
	return (
		<textarea
			className={cn(
				"scroll-fade-none field-sizing-content flex min-h-16 w-full rounded-lg border border-transparent bg-input px-2.5 py-2 text-base outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 dark:disabled:bg-input/80",
				className
			)}
			data-slot="textarea"
			{...props}
			{...steady}
		/>
	);
}

export { Textarea };
