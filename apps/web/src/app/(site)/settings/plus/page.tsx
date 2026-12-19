import type { Route } from "next";
import { permanentRedirect } from "next/navigation";

/** Titan+ perks are worn from the Loadout's Site part now (#933). */
export default function PlusSettingsRedirect() {
	permanentRedirect("/loadout?tab=site#plus" as Route);
}
