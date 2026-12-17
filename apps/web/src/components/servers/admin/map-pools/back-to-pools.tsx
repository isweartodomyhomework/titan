import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

import { POOLS_HREF } from "./pool-queries";

/** "All pools", the way back to the list. */
export function BackToPools() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={POOLS_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			All pools
		</Button>
	);
}
