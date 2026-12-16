// Fakes for withdrawals: the server's payout queue and the bot's Steam account.
import {
	BackendError,
	type OpenPayout,
	type PayoutBackend,
	type PayoutOrder,
} from "../src/backend";
import type { PayoutSteam, SentOffer } from "../src/steam-payouts";
import { OfferState, TradeStatus } from "../src/validator";
import { metals, PARTNER } from "./fixtures";

type State = "approved" | "returned" | "review" | "sending" | "sent" | "done";
interface Row extends PayoutOrder {
	active: boolean;
	claimedAt: string | null;
	reason: string;
	state: State;
	tradeOfferId: string | null;
}

/** Mirrors the server's payouts.ts: one claim at a time, each step once. */
export class FakePayoutBackend implements PayoutBackend {
	rows: Row[] = [];
	calls: string[] = [];
	/** Set: every call fails with it. */
	outage: BackendError | null = null;
	/** Set: the backend refuses the sent offer with it. */
	sentRefusal: BackendError | null = null;
	now = () => Date.now();

	add(over: Partial<Row> = {}): Row {
		const n = this.rows.length + 1;
		const row: Row = {
			active: false,
			claimedAt: null,
			message: `titan.tf withdrawal ${n}`,
			orderId: `order${n}`,
			reason: "",
			refined: 3,
			state: "approved",
			steamId: PARTNER,
			token: "tok_1234",
			tradeOfferId: null,
			...over,
		};
		this.rows.push(row);
		return row;
	}

	private call(name: string): void {
		this.calls.push(name);
		if (this.outage) {
			throw this.outage;
		}
	}

	private find(orderId: string): Row {
		const row = this.rows.find((r) => r.orderId === orderId);
		if (!row) {
			throw new BackendError(404, "NOT_FOUND", "no");
		}
		return row;
	}

	private handOut(row: Row): OpenPayout {
		return { ...row, state: row.state as OpenPayout["state"] };
	}

	async claimPayout() {
		await this.call("claim");
		const row = this.rows.find((r) => r.state === "approved");
		if (!row || this.rows.some((r) => r.state === "sending")) {
			return null;
		}
		row.state = "sending";
		row.claimedAt = new Date(this.now()).toISOString();
		return this.handOut(row);
	}

	async openPayouts() {
		await this.call("open");
		return this.rows
			.filter((r) => r.state === "sending" || r.state === "sent")
			.map((r) => this.handOut(r));
	}

	async payoutSent(input: { orderId: string; tradeOfferId: string }) {
		await this.call("sent");
		const row = this.find(input.orderId);
		if (this.sentRefusal) {
			throw this.sentRefusal;
		}
		row.state = "sent";
		row.tradeOfferId = input.tradeOfferId;
	}

	async payoutActive(input: { orderId: string }) {
		await this.call("active");
		this.find(input.orderId).active = true;
	}

	async settlePayout(input: {
		orderId: string;
		reason?: string;
		result: "delivered" | "failed";
	}) {
		await this.call(`settle:${input.result}`);
		const row = this.find(input.orderId);
		row.state = input.result === "delivered" ? "done" : "returned";
		row.reason = input.reason ?? "";
	}

	async releasePayout(input: { orderId: string; reason: string }) {
		await this.call(`release:${input.reason}`);
		const row = this.find(input.orderId);
		row.state = input.reason === "ESCROW" ? "returned" : "review";
		row.reason = input.reason;
	}
}

export class FakePayoutSteam implements PayoutSteam {
	metal = metals(10);
	offers = new Map<string, SentOffer>();
	escrow = { me: 0, them: 0 };
	sends = 0;
	/** "lost": the offer exists, but Steam's answer never came. "failed": it does not. */
	sendMode: "failed" | "lost" | "ok" = "ok";
	tradeStatus: number = TradeStatus.Complete;
	inventoryError: Error | null = null;
	now = () => Date.now();

	private read(offerId: string): SentOffer {
		const offer = this.offers.get(offerId);
		if (!offer) {
			throw new Error("no offer");
		}
		return offer;
	}

	async cancelSentOffer(offerId: string) {
		await Promise.resolve();
		this.read(offerId).state = OfferState.Canceled;
	}

	escrowDays() {
		return Promise.resolve(this.escrow);
	}

	findSent(message: string) {
		return Promise.resolve(
			[...this.offers.values()].filter((o) => o.message === message)
		);
	}

	freeRefined() {
		return this.inventoryError
			? Promise.reject(this.inventoryError)
			: Promise.resolve(this.metal.map((i) => i.assetid));
	}

	async sendRefined(input: Parameters<PayoutSteam["sendRefined"]>[0]) {
		this.sends += 1;
		await Promise.resolve();
		if (this.sendMode === "failed") {
			throw new Error("Steam said no");
		}
		const id = String(9_000_000_000 + this.sends);
		this.offers.set(id, {
			createdAt: this.now(),
			id,
			itemsToGive: this.metal.filter((i) => input.assetIds.includes(i.assetid)),
			itemsToReceive: 0,
			message: input.message,
			partner: input.steamId,
			state: OfferState.CreatedNeedsConfirmation,
		});
		if (this.sendMode === "lost") {
			throw new Error("send timed out");
		}
		return { offerId: id, status: "pending" as const };
	}

	async sentExchange() {
		await Promise.resolve();
		return { status: this.tradeStatus, tradeId: "77" };
	}

	async sentOffer(offerId: string) {
		await Promise.resolve();
		return this.read(offerId);
	}
}
