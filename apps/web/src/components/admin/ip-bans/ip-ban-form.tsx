"use client";

import { IP_BAN_LIMITS } from "@hype/contracts/ip-bans";
import { Button } from "@hype/ui/components/button";
import { Field, FieldDescription, FieldLabel } from "@hype/ui/components/field";
import { Input } from "@hype/ui/components/input";
import { Textarea } from "@hype/ui/components/textarea";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useId, useState } from "react";

import { FilterChips } from "@/components/admin/kit/controls";
import { Panel, PanelTitle } from "@/components/admin/kit/surface";
import { SimpleSelect } from "@/components/admin/simple-select";
import { toastError } from "@/components/commerce/use-api-error";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

import { IP_BANS_KEY } from "./ip-ban-list";

type Mode = "ip" | "player";

const MODES = [
	{ label: "Player and address", value: "player" },
	{ label: "Address only", value: "ip" },
] as const;

const LENGTHS = [
	{ label: "1 day", value: "1" },
	{ label: "3 days", value: "3" },
	{ label: "7 days", value: "7" },
	{ label: "30 days", value: "30" },
	{ label: "90 days", value: "90" },
	{ label: "1 year", value: "365" },
] as const;
const PERMANENT = { label: "Permanent", value: "0" } as const;

/**
 * Bans a player's account with the address of their last join, or (admins)
 * an address alone.
 */
export function IpBanForm({ isAdmin }: { isAdmin: boolean }) {
	const id = useId();
	const queryClient = useQueryClient();
	const attempt = useAttemptKey();
	const [mode, setMode] = useState<Mode>("player");
	const [who, setWho] = useState("");
	const [days, setDays] = useState("7");
	const [reason, setReason] = useState("");
	const byPlayer = mode === "player";
	const ban = useMutation({
		mutationFn: (body: Record<string, number | string>) =>
			api.post(`/api/admin/ip-bans${byPlayer ? "/player" : ""}`, body, {
				idempotencyKey: attempt.keyFor(body),
			}),
		onError: (error) => {
			attempt.settle(error);
			toastError(error);
		},
		onSuccess: () => {
			attempt.reset();
			setWho("");
			setReason("");
			queryClient.invalidateQueries({ queryKey: IP_BANS_KEY });
			toast.success("Banned. Game servers get the address within 5 minutes.");
		},
	});
	const changeMode = (next: Mode) => {
		setMode(next);
		setWho("");
		if (next === "ip" && days === PERMANENT.value) {
			setDays("7");
		}
	};
	const target = who.trim();
	const why = reason.trim();
	const submit = (e: FormEvent) => {
		e.preventDefault();
		ban.mutate({
			[byPlayer ? "steamId" : "ip"]: target,
			expiresInDays: Number(days),
			reason: why,
		});
	};
	return (
		<Panel>
			<PanelTitle
				hint="Everyone behind the same router or mobile network shares an address, so keep IP bans short."
				title="New IP ban"
			/>
			<form className="mt-4 grid gap-4" onSubmit={submit}>
				{isAdmin ? (
					<FilterChips
						label="What to ban"
						onChange={changeMode}
						options={MODES}
						value={mode}
					/>
				) : null}
				<div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
					<Field>
						<FieldLabel htmlFor={`${id}-who`}>
							{byPlayer ? "SteamID" : "IP address"}
						</FieldLabel>
						<Input
							autoComplete="off"
							id={`${id}-who`}
							maxLength={64}
							onChange={(e) => setWho(e.target.value)}
							required
							value={who}
						/>
						<FieldDescription>
							{byPlayer
								? "Any SteamID format. Bans the account and the address of their last join in the past 24 hours. The address ban ends with the account ban, or after a year at most."
								: "No account is banned. The ban ends after a year at most."}
						</FieldDescription>
					</Field>
					<Field>
						<FieldLabel htmlFor={`${id}-days`}>Length</FieldLabel>
						<SimpleSelect
							id={`${id}-days`}
							onChange={setDays}
							options={byPlayer ? [...LENGTHS, PERMANENT] : LENGTHS}
							value={days}
						/>
					</Field>
				</div>
				<Field>
					<FieldLabel htmlFor={`${id}-reason`}>Reason</FieldLabel>
					<Textarea
						id={`${id}-reason`}
						maxLength={500}
						minLength={IP_BAN_LIMITS.minReason}
						onChange={(e) => setReason(e.target.value)}
						required
						value={reason}
					/>
					<FieldDescription>
						{byPlayer
							? "The player reads this when they try to join. Leave the address out."
							: "Stored in the staff log. Leave the address out."}
					</FieldDescription>
				</Field>
				<div className="flex justify-end">
					<Button
						disabled={
							!target || why.length < IP_BAN_LIMITS.minReason || ban.isPending
						}
						type="submit"
						variant="destructive"
					>
						{byPlayer ? "Ban player and address" : "Ban address"}
					</Button>
				</div>
			</form>
		</Panel>
	);
}
