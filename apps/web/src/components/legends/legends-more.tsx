import type { UpdateCard } from "@hype/contracts/updates";
import { ArrowRightIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { OpenSection } from "@/components/core/open-section";

import { MORE, MORE_GROUPS, type MoreTile } from "./legends-more-data";

/** One tile: the page's name, an arrow and one line on what is there. */
function Tile({ tile }: { tile: Pick<MoreTile, "href" | "line" | "name"> }) {
	return (
		<li>
			<Link className="rotl-more-tile" href={tile.href as Route}>
				<span className="rotl-more-name">
					{tile.name}
					<ArrowRightIcon
						aria-hidden="true"
						className="rotl-more-arrow size-4"
					/>
				</span>
				<span className="rotl-more-line">{tile.line}</span>
			</Link>
		</li>
	);
}

/**
 * "And so much more": everything else that is new in this update, one tile
 * per page, in four groups. A tile shows only while its section is open, so
 * none leads to a page a switch holds off. First, "Latest": the newest
 * entries of the Updates hub (`feed`), so a new update shows here by itself.
 */
export function LegendsMore({ feed = [] }: { feed?: readonly UpdateCard[] }) {
	return (
		<section aria-labelledby="rotl-more-title" className="rotl-more" id="more">
			<div className="rotl-more-inner">
				<p className="rotl-chapter-kicker">Also new</p>
				<h2 className="rotl-band-title" id="rotl-more-title">
					And so much <mark className="rotl-tag">more</mark>
				</h2>
				{feed.length > 0 ? (
					<div className="rotl-more-group">
						<h3 className="rotl-more-group-title" id="rotl-more-latest">
							Latest
						</h3>
						<ul aria-labelledby="rotl-more-latest" className="rotl-more-grid">
							{feed.map((entry) => (
								<Tile
									key={entry.id}
									tile={{
										href: entry.href,
										line: entry.summary,
										name: entry.title,
									}}
								/>
							))}
						</ul>
					</div>
				) : null}
				{MORE_GROUPS.map((g) => (
					<div className="rotl-more-group" key={g.id}>
						<h3 className="rotl-more-group-title" id={`rotl-more-${g.id}`}>
							{g.title}
						</h3>
						<ul
							aria-labelledby={`rotl-more-${g.id}`}
							className="rotl-more-grid"
						>
							{MORE.filter((m) => m.group === g.id).map((m) => (
								<OpenSection href={m.href} key={m.href}>
									<Tile tile={m} />
								</OpenSection>
							))}
						</ul>
					</div>
				))}
			</div>
		</section>
	);
}
