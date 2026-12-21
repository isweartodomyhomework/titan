import type { ReactNode } from "react";

import { PageContainer, PageHeader } from "@/components/site/page-header";
import { StudioTabs } from "@/components/tf2/studio-tabs";
import { ValveNotice } from "@/components/tf2/valve-notice";

/**
 * Studio: the film maker (/sfm), the HUD builder (/sfm/hud, the old /hud) and
 * the MvM Mission Maker (/sfm/missions, #919) as tabs of one page under one
 * header (#742).
 */
export default function StudioLayout({ children }: { children: ReactNode }) {
	return (
		<PageContainer>
			<StudioTabs />
			<PageHeader title="Studio" />
			{children}
			<ValveNotice />
		</PageContainer>
	);
}
