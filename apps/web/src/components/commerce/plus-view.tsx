"use client";

import { PLUS_SUPPORT } from "@hype/contracts/plus-support";
import { Badge } from "@hype/ui/components/badge";
import { Button } from "@hype/ui/components/button";
import {
	Card,
	CardAction,
	CardDescription,
	CardFooter,
	CardHeader,
	CardTitle,
} from "@hype/ui/components/card";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsScroller,
	TabsTrigger,
} from "@hype/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import {
	CheckCircle2Icon,
	CreditCardIcon,
	GiftIcon,
	KeyRoundIcon,
	SettingsIcon,
	SparklesIcon,
	TrophyIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { BrandCard } from "@/components/items/brand-cards/brand-card";
import { PageContainer, PageHeader } from "@/components/site/page-header";
import { QueryError } from "@/components/site/query-state";
import { RelativeTime } from "@/components/site/relative-time";
import { KeyPaymentFlow } from "@/components/tradebot/key-payment/key-payment-flow";
import { scrollBehavior } from "@/lib/a11y";
import { api } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { steamSignInUrl } from "@/lib/steam-sign-in";
import { KeysCard, SubscribeCard, TrialCard } from "./plus-join";
import { PlusLoyalty } from "./plus-loyalty";
import { GAME_PERKS, WEBSITE_PERKS } from "./plus-perks";
import { GoalCard, PerkGrid, TopSubscribers } from "./plus-showcase";
import { PlusTry, TRY_PERKS, type TryPerk } from "./plus-try";
import type { PlusPage } from "./types";

/** plus.php: status, purchase options, free trial, gifting, perks, top subscribers. */
export function PlusView({ initial }: { initial: PlusPage | null }) {
	const { data, error, refetch } = useQuery({
		initialData: initial ?? undefined,
		queryFn: () => api.get<PlusPage>("/api/commerce/plus"),
		queryKey: ["commerce", "plus"],
	});
	const status = data?.status ?? null;
	// Only a real server cost makes a goal; none yet, so no card (#954).
	const goal = data?.goal ?? null;
	// Card checkout off: no Subscribe tab at all (no dead button); Keys first.
	const card = Boolean(data?.checkoutAvailable);
	const [tryPerk, setTryPerk] = useState<TryPerk>("Custom tag");
	const tryIt = (title: string) => {
		if (TRY_PERKS.has(title)) {
			setTryPerk(title as TryPerk);
			document
				.getElementById("try")
				?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
		}
	};

	return (
		<PageContainer>
			<PageHeader
				actions={<StatusPill status={status} />}
				description={
					status?.active
						? `${PLUS_SUPPORT.thanks} Your perks are below.`
						: `${PLUS_SUPPORT.lead} Subscribers keep the servers running and get perks in game and on the website.`
				}
				title="Titan+"
			/>
			{error && !data ? (
				<div className="mb-6">
					<QueryError
						error={error}
						onRetry={() => refetch()}
						title="Couldn't load Titan+ details"
					/>
				</div>
			) : null}

			{status?.firstTimeOffer || !status ? (
				<div className="mb-6 rounded-lg border border-dashed p-4 text-sm">
					<strong>Never subscribed to Titan+ before?</strong>{" "}
					<span className="text-muted-foreground">
						Your first subscription comes with one extra month for free.
						Claiming the free trial forfeits this bonus.
					</span>
				</div>
			) : null}

			<PlusTry onPick={setTryPerk} perk={tryPerk} />

			<div
				className={
					goal ? "grid gap-6 lg:grid-cols-[1fr_300px]" : "max-w-3xl space-y-6"
				}
			>
				<Tabs
					defaultValue={card ? "subscribe" : "keys"}
					key={card ? "card" : "keys"}
				>
					<TabsList className="w-full sm:w-fit">
						{card ? (
							<TabsTrigger value="subscribe">
								<CreditCardIcon />
								Subscribe
							</TabsTrigger>
						) : null}
						<TabsTrigger value="keys">
							<KeyRoundIcon />
							Keys
						</TabsTrigger>
						<TabsTrigger value="trial">
							<SparklesIcon />
							Free trial
						</TabsTrigger>
						<TabsTrigger value="gift">
							<GiftIcon />
							Gift
						</TabsTrigger>
					</TabsList>
					{card ? (
						<TabsContent className="pt-3" value="subscribe">
							<SubscribeCard available />
						</TabsContent>
					) : null}
					<TabsContent className="pt-3" value="keys">
						<KeyPaymentFlow
							fallback={<KeysCard tradeUrl={data?.tradeUrl ?? null} />}
							firstTimeOffer={Boolean(status?.firstTimeOffer)}
							lifetime={Boolean(status?.lifetime)}
						/>
					</TabsContent>
					<TabsContent className="pt-3" value="trial">
						<TrialCard
							claimed={Boolean(status?.trialClaimed)}
							groupUrl={data?.steamGroupUrl ?? ""}
						/>
					</TabsContent>
					<TabsContent className="pt-3" value="gift">
						<Card size="sm">
							<CardHeader>
								<CardTitle>Gift Titan+</CardTitle>
								<CardDescription>
									Titan+ passes can be bought with gems in the Gift Shop and
									sent to any player. They activate the subscription when used
									from the inventory.
								</CardDescription>
								<CardAction className="aspect-[1000/630] w-32 sm:w-44">
									<BrandCard
										label="Titan+ Access Pass"
										spec={{ kind: "plus" }}
									/>
								</CardAction>
							</CardHeader>
							<CardFooter>
								<Button nativeButton={false} render={<Link href="/gifts" />}>
									<GiftIcon />
									Open the Gift Shop
								</Button>
							</CardFooter>
						</Card>
					</TabsContent>
				</Tabs>
				{goal ? <GoalCard goal={goal} /> : null}
			</div>

			<p className="mt-6 text-muted-foreground text-sm">
				<Link
					className="font-medium text-foreground underline underline-offset-4"
					href="/settings/connections"
				>
					Link Discord
				</Link>{" "}
				to get the Titan+ role.
			</p>

			{status ? (
				<div className="mt-8">
					<PlusLoyalty
						active={status.active}
						months={status.loyalty?.months ?? 0}
					/>
				</div>
			) : null}

			<Tabs className="mt-8" defaultValue="game">
				<TabsScroller>
					<TabsList variant="line">
						<TabsTrigger value="game">Game perks</TabsTrigger>
						<TabsTrigger value="website">Website perks</TabsTrigger>
						<TabsTrigger value="top">
							<TrophyIcon />
							Top subscribers
						</TabsTrigger>
					</TabsList>
				</TabsScroller>
				<TabsContent className="pt-3" value="game">
					<PerkGrid onTry={tryIt} perks={GAME_PERKS} tryable={TRY_PERKS} />
				</TabsContent>
				<TabsContent className="pt-3" value="website">
					<PerkGrid onTry={tryIt} perks={WEBSITE_PERKS} tryable={TRY_PERKS} />
				</TabsContent>
				<TabsContent className="pt-3" value="top">
					<TopSubscribers rows={data?.topSubscribers ?? []} />
				</TabsContent>
			</Tabs>
		</PageContainer>
	);
}

function StatusPill({ status }: { status: PlusPage["status"] }) {
	if (!status?.active) {
		return status ? (
			<Badge variant="outline">Not subscribed</Badge>
		) : (
			<Button
				nativeButton={false}
				render={<a href={steamSignInUrl("/plus")} />}
				variant="outline"
			>
				Sign in to see your status
			</Button>
		);
	}
	return (
		<div className="flex flex-wrap items-center gap-2">
			<Button
				nativeButton={false}
				render={<Link href="/billing" />}
				title={status.plusUntil ? formatDateTime(status.plusUntil) : ""}
			>
				<CheckCircle2Icon />
				{status.lifetime ? (
					"Lifetime Titan+"
				) : (
					<>
						Expires <RelativeTime date={status.plusUntil ?? Date.now()} />
					</>
				)}
			</Button>
			<Button
				nativeButton={false}
				render={<Link href="/settings/plus" />}
				variant="outline"
			>
				<SettingsIcon />
				Personalize
			</Button>
		</div>
	);
}
