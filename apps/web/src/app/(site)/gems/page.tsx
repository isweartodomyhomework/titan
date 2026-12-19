import type { Metadata } from "next";

import { ExchangeView } from "@/components/commerce/exchange-view";
import { RequireSignIn } from "@/components/commerce/require-sign-in";
import { CurrencyWallet } from "@/components/commerce/wallet/currency-wallet";

export const metadata: Metadata = {
	description: "Buy gems, and swap them for items and Titan+.",
	title: "Gems",
};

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
