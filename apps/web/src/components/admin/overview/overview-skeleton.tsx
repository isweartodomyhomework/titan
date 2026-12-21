import { Skeleton } from "@hype/ui/components/skeleton";

/** The overview's shapes while its numbers load (the range just changed). */
export function OverviewSkeleton() {
	return (
		<div aria-busy className="space-y-4">
			<span className="sr-only">Loading the overview</span>
			<div className="space-y-2">
				<Skeleton className="h-4 w-20" />
				<div className="-mx-4 flex gap-3 overflow-hidden px-4 md:mx-0 md:grid md:grid-cols-3 md:px-0 lg:grid-cols-5">
					{[0, 1, 2, 3, 4].map((i) => (
						<Skeleton
							className="h-[88px] w-[38%] shrink-0 rounded-xl md:w-auto"
							key={i}
						/>
					))}
				</div>
			</div>
			<div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
				{[0, 1, 2, 3].map((i) => (
					<Skeleton className="h-[124px] rounded-xl md:h-[132px]" key={i} />
				))}
			</div>
			<div className="grid gap-4 lg:grid-cols-3">
				<div className="space-y-4 lg:col-span-2">
					<Skeleton className="h-[290px] rounded-xl md:h-[400px]" />
					<Skeleton className="h-[330px] rounded-xl md:h-[390px]" />
				</div>
				<div className="space-y-4">
					<Skeleton className="h-[340px] rounded-xl" />
					<Skeleton className="h-[300px] rounded-xl" />
				</div>
			</div>
		</div>
	);
}
