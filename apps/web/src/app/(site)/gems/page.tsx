import type { Metadata } from "next";

import { ExchangeView } from "@/components/commerce/exchange-view";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { CurrencyWallet } from "@/components/commerce/wallet/currency-wallet";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
	description: "Buy gems, and swap them for items and Titan+.",
	path: "/gems",
	title: "Gems",
});

export default function GemsPage() {
	return (
		<RequireSignIn
			callbackURL="/gems"
			preview={<CurrencyWallet className="mb-6 max-w-md" />}
			title="Gems"
		>
			<ExchangeView />
		</RequireSignIn>
	);
}
