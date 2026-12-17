import { Button } from "@hype/ui/components/button";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";

import { CONFIGS_HREF } from "./config-queries";

/** "All configs", the way back to the list. */
export function BackToConfigs() {
	return (
		<Button
			nativeButton={false}
			render={<Link href={CONFIGS_HREF} />}
			variant="outline"
		>
			<ArrowLeftIcon data-icon="inline-start" />
			All configs
		</Button>
	);
}
