"use client";

// The Wants side's two kinds that are not an item: a price in keys and
// metal, or offers in the trader's own words. The item kind is the shared
// item picker in want-dialog.tsx.

import {
	MAX_OFFERS_TEXT,
	MAX_PRICE_KEYS,
	priceSchema,
	refinedToScrap,
	tradeTextSchema,
} from "@hype/contracts/tf2-trading";
import { Button } from "@hype/ui/components/button";
import { Input } from "@hype/ui/components/input";
import { type FormEvent, type ReactNode, useState } from "react";

import type { DraftWant } from "./post-draft";

const offersSchema = tradeTextSchema(MAX_OFFERS_TEXT, 1);

function Problem({ children }: { children: ReactNode }) {
	return children ? (
		<p className="text-destructive text-sm" role="alert">
			{children}
		</p>
	) : null;
}

export function PriceWant({ onPick }: { onPick: (want: DraftWant) => void }) {
	const [keys, setKeys] = useState("");
	const [refined, setRefined] = useState("");
	const [problem, setProblem] = useState("");
	const submit = (event: FormEvent) => {
		event.preventDefault();
		const scrap = refined.trim() ? refinedToScrap(refined) : 0;
		if (scrap === undefined) {
			setProblem("Write metal in refined, as in 1.33 or 0.11.");
			return;
		}
		const price = priceSchema.safeParse({
			keys: keys.trim() ? Number(keys) : 0,
			scrap,
		});
		if (!price.success) {
			setProblem("Name at least one key or some metal.");
			return;
		}
		onPick({ kind: "currency", price: price.data });
	};
	return (
		<form className="space-y-3" onSubmit={submit}>
			<div className="grid grid-cols-2 gap-2">
				<Input
					aria-label="Keys"
					autoFocus
					inputMode="numeric"
					max={MAX_PRICE_KEYS}
					min={0}
					onChange={(event) => setKeys(event.target.value)}
					placeholder="Keys"
					step={1}
					type="number"
					value={keys}
				/>
				<Input
					aria-label="Refined metal"
					inputMode="decimal"
					onChange={(event) => setRefined(event.target.value)}
					placeholder="Refined, as in 1.33"
					value={refined}
				/>
			</div>
			<Problem>{problem}</Problem>
			<Button type="submit">Add price</Button>
		</form>
	);
}

export function OffersWant({ onPick }: { onPick: (want: DraftWant) => void }) {
	const [text, setText] = useState("");
	const [problem, setProblem] = useState("");
	const submit = (event: FormEvent) => {
		event.preventDefault();
		const checked = offersSchema.safeParse(text);
		if (!checked.success) {
			setProblem(checked.error.issues[0]?.message ?? "Write what you take.");
			return;
		}
		onPick({ kind: "offers", text: checked.data });
	};
	return (
		<form className="space-y-3" onSubmit={submit}>
			<Input
				aria-label="What offers you take"
				autoFocus
				maxLength={MAX_OFFERS_TEXT}
				onChange={(event) => setText(event.target.value)}
				placeholder="Offers, any craft hat, unusual overpay"
				value={text}
			/>
			<Problem>{problem}</Problem>
			<Button disabled={!text.trim()} type="submit">
				Add offers
			</Button>
		</form>
	);
}
