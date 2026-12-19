"use client";

import {
	type ChangeEvent,
	type Ref,
	useCallback,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import { isSteadyType, syncSteadyBox, textOf } from "../lib/steady-value";

type Box = HTMLInputElement | HTMLTextAreaElement;
type BoxValue = string | number | readonly string[] | undefined;

interface SteadyProps<E extends Box> {
	defaultValue?: BoxValue;
	onChange?: (event: ChangeEvent<E>) => void;
	ref?: Ref<E>;
	type?: string;
	value?: BoxValue;
}

function assignRef<E>(ref: Ref<E> | undefined, node: E | null) {
	if (typeof ref === "function") {
		ref(node);
	} else if (ref) {
		ref.current = node;
	}
}

/**
 * The props that make a controlled text box steady (lib/steady-value): the
 * box starts with the page's value and React leaves it alone from then on;
 * after each render, and after each change the page may have turned down,
 * the page's value is written in only where it differs, caret kept. Boxes
 * without a `value`, and number, date or file inputs, pass through as they
 * are.
 */
export function useSteadyValue<E extends Box>({
	defaultValue,
	onChange,
	ref,
	type,
	value,
}: SteadyProps<E>) {
	const steady = value !== undefined && isSteadyType(type);
	const box = useRef<E | null>(null);
	const latest = useRef(textOf(value));
	latest.current = textOf(value);
	const [initial] = useState(() => textOf(value));

	const sync = useCallback(() => {
		if (box.current) {
			syncSteadyBox(box.current, latest.current);
		}
	}, []);

	useLayoutEffect(() => {
		if (steady) {
			sync();
		}
	});

	const setRef = useCallback(
		(node: E | null) => {
			box.current = node;
			assignRef(ref, node);
		},
		[ref]
	);

	if (!steady) {
		return { defaultValue, onChange, ref, value };
	}
	return {
		defaultValue: initial,
		onChange: (event: ChangeEvent<E>) => {
			onChange?.(event);
			// A change the page did not take (no new value) goes back out, as
			// React does for a controlled box.
			queueMicrotask(sync);
		},
		ref: setRef,
		value: undefined,
	};
}
