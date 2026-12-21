// The birthday emails' gift picture: GET /api/core/email/hat/<year>/<avatar>.png
// (the player's birthday) and /titan-hat/<year>/<avatar>.png (Titan's
// birthday, 10 November) → the year's hat on that Steam picture, one PNG
// (services/email/hat-avatar-render.ts). Public and cookie-free, because mail clients and
// their image proxies fetch it. <avatar> is a Steam picture hash or
// "default"; the server only ever asks Steam for that hash's own picture.

import type { Context } from "hono";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, notFound, rateLimit, validate } from "../../lib/http";
import { describe } from "../../lib/route-meta";
import type { HatSeries } from "../../services/email/hat-avatar";
import {
	avatarKey,
	hatAvatars,
	hatYear,
} from "../../services/email/hat-avatar-render";

/** A real picture is kept a day by browsers and image proxies; a fallback ten minutes. */
const PICTURE_MAX_AGE = 24 * 60 * 60;
const FALLBACK_MAX_AGE = 10 * 60;

const FILE = /^([0-9a-f]{40}|default)\.png$/;

const hatParams = z.object({
	file: z.string().regex(FILE, "a picture hash or default, as .png"),
	year: z.coerce.number().int().min(2000).max(2999),
});

// Image proxies (Gmail, Outlook) share a few addresses: a wide window,
// kept per process (a hit costs no database write). Both series share it.
const pictureLimit = rateLimit({
	by: "ip",
	key: "core.email.hat",
	max: 600,
	store: "memory",
	windowMs: 60_000,
});

/** The picture for one series; 404 for a year without a hat or a bad name. */
async function servePicture(
	series: HatSeries,
	file: string,
	year: number
): Promise<Response> {
	const key = FILE.exec(file)?.[1] ?? "";
	if (!(hatYear(year, series) && avatarKey(key))) {
		throw notFound("No such picture.");
	}
	const picture = await hatAvatars.picture(year, key, series);
	const fallback = key !== "default" && !picture.avatar;
	return new Response(Buffer.from(picture.png), {
		headers: {
			"cache-control": `public, max-age=${fallback ? FALLBACK_MAX_AGE : PICTURE_MAX_AGE}`,
			"content-type": "image/png",
			"x-content-type-options": "nosniff",
		},
	});
}

type HatContext = Context<
	AppEnv,
	string,
	{ out: { param: z.infer<typeof hatParams> } }
>;

const pictureOf = (series: HatSeries) => (c: HatContext) => {
	const { file, year } = c.req.valid("param");
	return servePicture(series, file, year);
};

export const emailHatRoutes = new Hono<AppEnv>()
	.get(
		"/hat/:year/:file",
		describe({
			contentType: "image/png",
			errors: [{ code: "NOT_FOUND", status: 404 }],
			summary:
				"The birthday email's picture: the year's birthday hat on a Steam avatar",
		}),
		pictureLimit,
		validate("param", hatParams),
		pictureOf("birthday")
	)
	.get(
		"/titan-hat/:year/:file",
		describe({
			contentType: "image/png",
			errors: [{ code: "NOT_FOUND", status: 404 }],
			summary:
				"The Titan birthday email's picture: the year's Titan birthday hat on a Steam avatar",
		}),
		pictureLimit,
		validate("param", hatParams),
		pictureOf("titan")
	);
