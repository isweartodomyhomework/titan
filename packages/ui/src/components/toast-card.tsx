import { cn } from "cn";
import type { CSSProperties, ReactNode } from "react";

/*
 * The one titan toast, for toasts that carry more than a line of text: live
 * notices, level-ups, struck coins, tier-ups, community milestones. It is
 * the same inverted capsule as the Toaster's own toasts (sonner.tsx): the
 * round badge on the left with the closing timer ring around it, a bold
 * title, a soft description and an optional action pill on the right. Show
 * it with `toast.custom(() => <ToastCard ... />)`. Styles: `.cn-toast-card`
 * in styles/toast.css.
 */

/** The class for a toast's action: a pill in the page colour. */
export const toastActionClass = "cn-toast-action";

export type ToastTone = "error" | "info" | "success" | "warning";

export function ToastCard({
	badge,
	art = false,
	tone = "info",
	hue,
	eyebrow,
	title,
	description,
	action,
	className,
}: {
	/** The badge's content: an icon, or art that fills the badge (`art`). */
	badge: ReactNode;
	/** The badge content is round art of its own (a coin, a level hex). */
	art?: boolean;
	/** The badge and timer colour, as the Toaster's types. */
	tone?: ToastTone;
	/** An oklch hue for the badge and timer instead of the tone's colour. */
	hue?: number;
	/** A short label above the title ("Activity", "Weekly goal"). */
	eyebrow?: ReactNode;
	title: ReactNode;
	description?: ReactNode;
	/** One action, styled with `toastActionClass`. */
	action?: ReactNode;
	className?: string;
}) {
	return (
		<div
			className={cn("cn-toast-card", className)}
			data-hue={hue === undefined ? undefined : ""}
			data-tone={tone}
			style={
				hue === undefined ? undefined : ({ "--toast-h": hue } as CSSProperties)
			}
		>
			<span
				aria-hidden="true"
				className="cn-toast-badge"
				data-art={art ? "" : undefined}
			>
				{badge}
			</span>
			<div className="cn-toast-text">
				{eyebrow ? <p className="cn-toast-eyebrow">{eyebrow}</p> : null}
				<p className="cn-toast-title">{title}</p>
				{description ? (
					<p className="cn-toast-description">{description}</p>
				) : null}
			</div>
			{action ? <div className="cn-toast-actions">{action}</div> : null}
		</div>
	);
}
