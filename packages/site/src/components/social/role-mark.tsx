"use client";

import {
	ROLE_MARKS,
	type RoleMarkKind,
	type RoleMarkShape,
} from "@hype/contracts/role-marks";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@hype/ui/components/tooltip";
import { cn } from "@hype/ui/lib/utils";
import { DiamondIcon, HeartIcon, StarIcon } from "lucide-react";
import {
	type MouseEvent,
	type PointerEvent,
	useEffect,
	useId,
	useRef,
	useState,
} from "react";

/** How long a tapped mark keeps its tooltip open on a touch screen (ms). */
const TAP_TIP_MS = 2500;

function Glyph({
	gradient,
	shape,
}: {
	gradient?: readonly [string, string];
	shape: RoleMarkShape;
}) {
	// An SVG id: React's ids hold characters a url(#…) reference may not.
	const gradientId = `role-mark-${useId().replace(/[^\w-]/g, "")}`;
	if (shape === "heart") {
		const paint = gradient ? `url(#${gradientId})` : "currentColor";
		return (
			<HeartIcon
				aria-hidden="true"
				className="size-full"
				fill={paint}
				stroke={paint}
				strokeWidth={1.5}
			>
				{gradient ? (
					<defs>
						<linearGradient id={gradientId} x1="0" x2="0.35" y1="0" y2="1">
							<stop offset="0%" stopColor={gradient[0]} />
							<stop offset="100%" stopColor={gradient[1]} />
						</linearGradient>
					</defs>
				) : null}
			</HeartIcon>
		);
	}
	if (shape === "diamond") {
		return (
			<DiamondIcon
				aria-hidden="true"
				className="size-full"
				fill="currentColor"
				strokeWidth={1.5}
			/>
		);
	}
	return (
		<StarIcon
			aria-hidden="true"
			className="size-full"
			fill="currentColor"
			strokeWidth={1.5}
		/>
	);
}

/**
 * One role mark (#766, #767, #1342): the coloured symbol of a staff role,
 * Titan+ (a pink gradient heart) or Contributor (a teal diamond) next to a
 * player's name, the same marks game chat draws.
 * The role's name is only in the tooltip: on hover with a mouse, on a tap on
 * a touch screen (the tap opens the tooltip instead of following a link the
 * mark sits in). `label` replaces the tooltip text, such as the Contributor's
 * list of repositories. The one place every role mark is drawn.
 */
export function RoleMark({
	className,
	kind,
	label,
}: {
	className?: string;
	kind: RoleMarkKind;
	label?: string;
}) {
	const look = ROLE_MARKS[kind];
	const text = label ?? look.label;
	const [open, setOpen] = useState(false);
	const mark = useRef<HTMLSpanElement>(null);
	// The last press came from a finger or pen (hover tooltips ignore those).
	const touch = useRef<boolean>(false);
	const openAtPress = useRef<boolean>(false);

	useEffect(() => {
		if (!(open && touch.current)) {
			return;
		}
		const close = () => setOpen(false);
		const outside = (event: globalThis.PointerEvent) => {
			if (!mark.current?.contains(event.target as Node)) {
				close();
			}
		};
		const timer = window.setTimeout(close, TAP_TIP_MS);
		document.addEventListener("pointerdown", outside, true);
		window.addEventListener("scroll", close, { capture: true, once: true });
		return () => {
			window.clearTimeout(timer);
			document.removeEventListener("pointerdown", outside, true);
			window.removeEventListener("scroll", close, true);
		};
	}, [open]);

	const onPointerDown = (event: PointerEvent<HTMLSpanElement>) => {
		touch.current = event.pointerType !== "mouse";
		openAtPress.current = open;
	};
	const onPointerEnter = (event: PointerEvent<HTMLSpanElement>) => {
		if (event.pointerType === "mouse") {
			touch.current = false;
		}
	};
	const onClick = (event: MouseEvent<HTMLSpanElement>) => {
		if (!touch.current) {
			return;
		}
		event.preventDefault();
		event.stopPropagation();
		setOpen(!openAtPress.current);
	};

	return (
		<Tooltip
			onOpenChange={(next) => {
				// A tapped tooltip closes on its own timer or the next tap.
				if (!touch.current) {
					setOpen(next);
				}
			}}
			open={open}
		>
			<TooltipTrigger
				render={
					// biome-ignore lint/a11y/noNoninteractiveElementInteractions: a touch-only tap that shows the aria-label's text; mouse hover and screen readers get the same name without it
					// biome-ignore lint/a11y/useKeyWithClickEvents: same; the mark takes no focus, keyboards and screen readers read its aria-label
					<span
						aria-label={text}
						className={cn(
							"inline-flex size-3.5 shrink-0 items-center justify-center",
							className
						)}
						data-role-mark={kind}
						onClick={onClick}
						onPointerDown={onPointerDown}
						onPointerEnter={onPointerEnter}
						ref={mark}
						role="img"
						style={{ color: look.color }}
					/>
				}
			>
				<Glyph gradient={look.gradient} shape={look.shape} />
			</TooltipTrigger>
			<TooltipContent>{text}</TooltipContent>
		</Tooltip>
	);
}
