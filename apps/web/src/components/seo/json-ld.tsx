import { absoluteUrl, SITE_NAME, SITE_URL } from "@/lib/seo";

/** One schema.org node or a list of them. */
export type JsonLdData = Record<string, unknown> | Record<string, unknown>[];

const LT = /</g;

/**
 * A JSON-LD block. Data blocks are not executed, so the CSP nonce is not
 * needed; `<` is escaped so text from users cannot close the script tag.
 */
export function JsonLd({ data }: { data: JsonLdData }) {
	const graph = Array.isArray(data)
		? { "@context": "https://schema.org", "@graph": data }
		: { "@context": "https://schema.org", ...data };
	return (
		<script
			// biome-ignore lint/security/noDangerouslySetInnerHtml: escaped JSON data block
			dangerouslySetInnerHTML={{
				__html: JSON.stringify(graph).replace(LT, "\\u003c"),
			}}
			type="application/ld+json"
		/>
	);
}

/** A crumb: the visible name and the path it links to. */
export interface Crumb {
	name: string;
	path: string;
}

/** A BreadcrumbList from Home down to the current page. */
export function breadcrumbList(crumbs: Crumb[]): Record<string, unknown> {
	const all = [{ name: SITE_NAME, path: "/" }, ...crumbs];
	return {
		"@type": "BreadcrumbList",
		itemListElement: all.map((crumb, index) => ({
			"@type": "ListItem",
			item: absoluteUrl(crumb.path),
			name: crumb.name,
			position: index + 1,
		})),
	};
}

/** The site's Organization node, referenced by id from other nodes. */
export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
/** The WebSite node id. */
export const WEBSITE_ID = `${SITE_URL}/#website`;
