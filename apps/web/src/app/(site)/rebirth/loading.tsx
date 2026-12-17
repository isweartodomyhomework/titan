import { RebirthView } from "@/components/rebirth/rebirth-view";
import { SAMPLE_REBIRTH_READY } from "@/components/rebirth/sample-rebirth";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { SampleSkeleton } from "@/components/site/skullet";

/** The rebirth page while it loads: its real layout from a sample, barred. */
export default function RebirthLoading() {
	return (
		<PageContainer>
			<SampleSkeleton id="rebirth" label="Loading your rebirth">
				<PageHeader
					description="Start your level over for a permanent career XP boost, a badge and a mark on your level."
					title="Rebirth"
				/>
				<RebirthView initial={SAMPLE_REBIRTH_READY} />
			</SampleSkeleton>
		</PageContainer>
	);
}
