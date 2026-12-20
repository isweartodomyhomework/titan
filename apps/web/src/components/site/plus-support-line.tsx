"use client";

import { hasActivePlus } from "@hype/contracts/plus-support";

import { useMe } from "@/hooks/use-me";

/** Signed-in with an active Titan+? `undefined` while the session loads. */
export function usePlusActive(): boolean | undefined {
	const me = useMe();
	if (me.isPending) {
		return undefined;
	}
	return hasActivePlus(me.data?.profile?.plusUntil);
}
