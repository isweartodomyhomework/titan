import type { ChatAuthor, ChatBadge } from "@hype/contracts/chat";
import { roleMarkOf } from "@hype/contracts/role-marks";
import { RoleMark } from "@hype/site/components/social/role-mark";
import {
	Avatar,
	AvatarFallback,
	AvatarImage,
} from "@hype/ui/components/avatar";
import { cn } from "cn";
import type { CSSProperties } from "react";

import { shownImage } from "../lib/images";
import { openSitePage } from "../lib/site-pages";
import { classLook } from "../lib/web-assets";

// The author pieces of the website's chat (apps/web/src/components/chat/
// author.tsx) for the launcher: the avatar with the class silhouette when a
// player has no picture and the Santa hat in December, the name in the
// player's colour linking to their profile on titan.tf, and the role mark
// (the website's own, from packages/site).

/** The website's Christmas decor runs through December. */
const isChristmas = () => new Date().getMonth() === 11;

/** A Santa hat worn by a round avatar (the website's seasonal/santa-hat.tsx). */
function SantaHat() {
	if (!isChristmas()) {
		return null;
	}
	return (
		<svg
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 z-10 size-full overflow-visible drop-shadow-[0_1px_1px_rgb(0_0_0/0.3)]"
			fill="none"
			viewBox="0 0 100 100"
			xmlns="http://www.w3.org/2000/svg"
		>
			<g transform="rotate(-20 50 50)">
				<g transform="translate(50 14) scale(0.92 1)">
					<path
						d="M29 1.6C29-17 22-34 4-41C-12-47-34-42.5-44-30.6C-47-27-46-23-42-23C-34-30.6-24-32-22-25.5C-27-19-29-8.5-29 1.6A45 45 0 0 1 29 1.6Z"
						fill="rgb(220 38 38)"
					/>
					<circle cx="-45.5" cy="-25.5" fill="rgb(244 244 245)" r="7.5" />
				</g>
				<path
					d="M22.3 14.5A45 45 0 0 1 77.7 14.5"
					stroke="rgb(244 244 245)"
					strokeLinecap="round"
					strokeWidth="12"
				/>
			</g>
		</svg>
	);
}

export function AuthorAvatar({
	author,
	className,
}: {
	author: Pick<ChatAuthor, "avatar" | "name">;
	className?: string;
}) {
	const avatar = shownImage(author.avatar);
	const look = classLook(author.name);
	return (
		<Avatar className={className}>
			{avatar ? (
				<AvatarImage alt="" referrerPolicy="no-referrer" src={avatar} />
			) : null}
			<AvatarFallback className="overflow-hidden" style={look.style}>
				{look.href ? (
					<svg aria-hidden="true" className="block size-full" focusable="false">
						<use href={look.href} />
					</svg>
				) : null}
			</AvatarFallback>
			<SantaHat />
		</Avatar>
	);
}

/**
 * Staff / Titan+ mark (#767): the website's role symbol, with the role's name
 * in the tooltip. The owner wears Admin's mark and name.
 */
export function RoleBadge({ badge }: { badge: ChatBadge }) {
	return badge ? <RoleMark kind={roleMarkOf(badge)} /> : null;
}

/** Opens a player's titan.tf profile. */
export function openProfile(steamId: string) {
	openSitePage(`/u/${steamId}`);
}

/** The player's name in their site colour; opens their profile. */
export function AuthorName({
	author,
	className,
}: {
	author: ChatAuthor;
	className?: string;
}) {
	return (
		<button
			className={cn(
				"ln-name rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
				className
			)}
			onClick={() => openProfile(author.steamId)}
			style={
				author.nameColor
					? ({ "--name": `#${author.nameColor}` } as CSSProperties)
					: undefined
			}
			title={`${author.name}'s profile`}
			type="button"
		>
			{author.name}
		</button>
	);
}
