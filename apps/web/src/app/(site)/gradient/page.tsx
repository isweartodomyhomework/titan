import type { Metadata } from "next";

import { GradientView } from "@/components/gradient/gradient-view";
import { breadcrumbList, JsonLd } from "@/components/seo/json-ld";
import {
	findGradient,
	GRADIENT_PARAM,
	randomGradient,
} from "@/lib/gradients/gradients";
import { pageMetadata } from "@/lib/seo";

interface Props {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** The `?g=` value of the request, the first one when it is repeated. */
async function requested(searchParams: Props["searchParams"]) {
	const value = (await searchParams)[GRADIENT_PARAM];
	return Array.isArray(value) ? value[0] : value;
}

export async function generateMetadata({
	searchParams,
}: Props): Promise<Metadata> {
	const shared = findGradient(await requested(searchParams));
	const base = pageMetadata({
		description:
			"A random named colour gradient across the whole window on every visit, the old titan.tf easter egg. Copy its CSS, draw a new one or copy a link to share it.",
		path: "/gradient",
		title: "Gradient",
	});
	return shared ? { ...base, title: `${shared.name} gradient` } : base;
}

/**
 * The legacy gradient.php easter egg: a random named gradient over the whole
 * window with its CSS to copy. No nav entry, like on the old site; the
 * address is the way in. Reading the search params makes the page render
 * per request, so every visit draws a new gradient.
 */
export default async function GradientPage({ searchParams }: Props) {
	const value = await requested(searchParams);
	const shared = findGradient(value);
	const gradient = shared ?? randomGradient();
	return (
		<>
			<JsonLd
				data={breadcrumbList([{ name: "Gradient", path: "/gradient" }])}
			/>
			<GradientView
				initialSlug={gradient.slug}
				missing={value && !shared ? value : undefined}
			/>
		</>
	);
}
