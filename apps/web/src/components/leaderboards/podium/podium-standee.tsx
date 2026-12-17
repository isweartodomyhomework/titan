import type { CSSProperties } from "react";
import { smallAvatar } from "@/lib/avatar";
import { classAvatar, TF_CLASSES, type TfClass } from "@/lib/class-avatar";

/**
 * A cardboard standee on the plinth: the picture in a metal rim on a little
 * stand, with a team stripe when the team is known. The picture is the avatar
 * (a Steam avatar or a worn still), else the class silhouette (the class
 * given, else one picked from the name). Decorative: the plaque carries the
 * words.
 */
export function PodiumStandee({
	avatarUrl,
	name,
	team,
	tf2Class,
}: {
	avatarUrl?: string | null;
	name: string;
	team?: "red" | "blu" | null;
	tf2Class?: string | null;
}) {
	// Steam's grey question mark counts as no picture (lib/avatar.ts).
	const src = smallAvatar(avatarUrl) ? avatarUrl : undefined;
	return (
		<span aria-hidden="true" className="podium-standee">
			<span className="podium-card" data-team={team ?? undefined}>
				<span className="podium-card-face">
					{src ? (
						// biome-ignore lint/performance/noImgElement: a remote avatar or worn still at a fixed size; next/image adds nothing here.
						<img alt="" decoding="async" height={184} src={src} width={184} />
					) : (
						<Silhouette name={name} tf2Class={tf2Class} />
					)}
				</span>
			</span>
			<span className="podium-foot" />
		</span>
	);
}

const isTfClass = (value: string | null | undefined): value is TfClass =>
	(TF_CLASSES as readonly string[]).includes(value ?? "");

/** The class silhouette on a TF2 paint (the class given, else one picked from the name). */
function Silhouette({
	name,
	tf2Class,
}: {
	name: string;
	tf2Class?: string | null;
}) {
	const picked = classAvatar(name);
	const given = tf2Class?.toLowerCase();
	const cls = isTfClass(given) ? given : picked.tfClass;
	const { tones } = picked;
	return (
		<span
			className="podium-silhouette"
			style={
				{
					"--lit": tones.lit,
					background: `radial-gradient(80% 70% at 50% 30%, ${tones.glow}, ${tones.base} 55%, ${tones.edge})`,
					color: tones.ink,
				} as CSSProperties
			}
		>
			<svg aria-hidden="true" focusable="false">
				<use href={`/avatars/class/${cls}.svg#s`} />
			</svg>
		</span>
	);
}
