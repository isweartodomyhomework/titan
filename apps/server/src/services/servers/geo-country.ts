// A new game server gets its country from its own address, so the staff
// lists show the real country (HK, US, DE) without a manual registry edit
// (titantf/titan#951). Best effort: a failed lookup leaves the row as it is
// and the next run tries again. The region follows from the country in
// serverRegion (./format.ts), so only countryId and flagId are written.
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

import { GameServerModel } from "@hype/db";

const LOOKUP_URL = "https://ipwho.is";
const LOOKUP_TIMEOUT_MS = 5000;
/** Rows looked up per run, so one run stays short and polite to the service. */
const MAX_PER_RUN = 10;
const BRACKETED_HOST = /^\[([^\]]+)\](?::\d+)?$/;
const COUNTRY_CODE = /^[A-Z]{2}$/;

/** The host part of a registry address ("host:port", "[v6]:port" or a bare host). */
export function hostOf(address: string): string {
	const value = address.trim();
	const bracketed = BRACKETED_HOST.exec(value);
	if (bracketed) {
		return bracketed[1] ?? "";
	}
	if (isIP(value)) {
		return value;
	}
	const colon = value.lastIndexOf(":");
	return colon > 0 ? value.slice(0, colon) : value;
}

/** A two-letter country code from the lookup reply, or null. */
export function parseCountry(body: unknown): string | null {
	if (!body || typeof body !== "object") {
		return null;
	}
	const { country_code: code, success } = body as {
		country_code?: unknown;
		success?: unknown;
	};
	if (success !== true || typeof code !== "string") {
		return null;
	}
	const upper = code.trim().toUpperCase();
	return COUNTRY_CODE.test(upper) ? upper : null;
}

/** The IP of a host name (or the host itself when it is an IP), null when unknown. */
export async function ipOf(host: string): Promise<string | null> {
	if (!host) {
		return null;
	}
	if (isIP(host)) {
		return host;
	}
	try {
		return (await lookup(host)).address;
	} catch {
		return null;
	}
}

/** The country of one address, or null when it cannot be told. */
export async function lookupCountry(address: string): Promise<string | null> {
	const ip = await ipOf(hostOf(address));
	if (!ip) {
		return null;
	}
	try {
		const res = await fetch(
			`${LOOKUP_URL}/${encodeURIComponent(ip)}?fields=success,country_code`,
			{
				headers: { accept: "application/json" },
				signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
			}
		);
		return res.ok ? parseCountry(await res.json()) : null;
	} catch {
		return null;
	}
}

/** Fill the country of every server row that has none yet. */
export async function fillMissingCountries(): Promise<{
	checked: number;
	filled: number;
}> {
	const rows = await GameServerModel.find(
		{ $or: [{ countryId: "" }, { countryId: { $exists: false } }] },
		{ _id: 1, address: 1 }
	)
		.limit(MAX_PER_RUN)
		.lean();
	const results = await Promise.all(
		rows.map(async (row) => {
			const country = await lookupCountry(row.address);
			if (!country) {
				return 0;
			}
			// Only when still empty, so a staff edit made meanwhile wins.
			const res = await GameServerModel.updateOne(
				{
					_id: row._id,
					$or: [{ countryId: "" }, { countryId: { $exists: false } }],
				},
				{ $set: { countryId: country, flagId: country.toLowerCase() } }
			);
			return res.modifiedCount;
		})
	);
	return {
		checked: rows.length,
		filled: results.reduce((sum, n) => sum + n, 0),
	};
}
