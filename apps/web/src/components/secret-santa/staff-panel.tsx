"use client";

import { hasRole } from "@hype/auth/role-rank";
import type { SantaEventView } from "@hype/contracts/secret-santa";
import type {
	SantaNumbers,
	SantaStaffOverview,
} from "@hype/contracts/secret-santa-staff";
import { useQuery } from "@tanstack/react-query";
import { Num } from "@/components/core/num";
import { QueryView } from "@/components/site/query-state";
import { useMe } from "@/hooks/use-me";
import { api } from "@/lib/api-client";

import { SAMPLE_OVERVIEW } from "./santa-sample";
import { CancelEvent, MinimumEditor, ScheduleEditor } from "./staff-schedule";
import { SANTA_KEY } from "./use-santa";

const BASE = "/api/secret-santa/admin";
const STAFF_KEY = [...SANTA_KEY, "staff"] as const;

const NUMBER_LABELS: [keyof SantaNumbers, string][] = [
	["wrapped", "Gifts in"],
	["waiting", "Waiting for a match"],
	["matched", "Matched"],
	["opened", "Gifts opened"],
	["returned", "Gifts returned"],
];

function Numbers({ numbers }: { numbers: SantaNumbers }) {
	return (
		<dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
			{NUMBER_LABELS.map(([key, label]) => (
				<div className="rounded-xl bg-tint p-3" key={key}>
					<dt className="text-muted-foreground text-xs">{label}</dt>
					<dd className="font-display font-extrabold text-3xl tabular-nums leading-none">
						<Num value={numbers[key]} />
					</dd>
				</div>
			))}
		</dl>
	);
}

/**
 * Staff tools, on the event page itself: the numbers for moderators, the
 * schedule, the minimum and cancel for root. Each year's event is created by
 * the site itself.
 */
export function StaffPanel({ event }: { event: SantaEventView | null }) {
	const { data: me } = useMe();
	const role = me?.user.role;
	const isRoot = hasRole(role, "root");
	const overview = useQuery({
		queryFn: () => api.get<SantaStaffOverview>(`${BASE}/overview`),
		queryKey: [...STAFF_KEY, "overview", event?.stage ?? "none"],
	});
	return (
		<section
			aria-labelledby="sd-staff"
			className="space-y-5 rounded-2xl bg-card p-4 sm:p-6"
		>
			<div>
				<h2
					className="font-display font-extrabold text-2xl uppercase leading-none"
					id="sd-staff"
				>
					Staff
				</h2>
				<p className="mt-1 text-muted-foreground text-sm">
					Only staff see this part. Every change here is written to the staff
					log with your reason.
				</p>
			</div>
			<QueryView
				data={overview.data}
				empty={
					<p className="text-muted-foreground text-sm">
						There is no event right now. The site creates the next one on 1
						December.
					</p>
				}
				error={overview.error}
				isEmpty={(value) => !value.event}
				label="Loading the event numbers"
				loading={overview.isPending}
				onRetry={overview.refetch}
				sample={SAMPLE_OVERVIEW}
			>
				{({ editable, event: current, numbers }) => (
					<div className="space-y-5">
						{numbers ? <Numbers numbers={numbers} /> : null}
						{isRoot && current ? (
							<>
								<ScheduleEditor editable={editable} event={current} />
								<MinimumEditor event={current} />
							</>
						) : null}
					</div>
				)}
			</QueryView>
			{isRoot && event && event.stage !== "cancelled" ? (
				<CancelEvent event={event} />
			) : null}
		</section>
	);
}
