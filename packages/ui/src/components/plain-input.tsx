"use client";

import type * as React from "react";

import { useSteadyValue } from "../hooks/use-steady-value";

/**
 * A bare `<input>` with no styles of its own, for boxes styled in place
 * (sentence pickers, chip inputs, cmdk). Like `Input`, a typed value is
 * never written back under the caret (#988).
 */
function PlainInput({
	defaultValue,
	onChange,
	ref,
	type,
	value,
	...props
}: React.ComponentProps<"input">) {
	const steady = useSteadyValue<HTMLInputElement>({
		defaultValue,
		onChange,
		ref,
		type,
		value,
	});
	return <input type={type} {...props} {...steady} />;
}

/** A bare `<textarea>`, steady the same way as `PlainInput`. */
function PlainTextarea({
	defaultValue,
	onChange,
	ref,
	value,
	...props
}: React.ComponentProps<"textarea">) {
	const steady = useSteadyValue<HTMLTextAreaElement>({
		defaultValue,
		onChange,
		ref,
		value,
	});
	return <textarea {...props} {...steady} />;
}

export { PlainInput, PlainTextarea };
