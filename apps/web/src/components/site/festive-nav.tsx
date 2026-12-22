"use client";

import { cn } from "@hype/ui/lib/utils";
import { CalendarDaysIcon, GiftIcon, type LucideIcon } from "lucide-react";
import { useId } from "react";

import {
	Tf2Bulb,
	Tf2LightDefs,
	Tf2Wire,
	tf2Tone,
} from "@/components/holiday/tf2-lights";
import {
	ICON_BOX,
	label,
	type Mode,
	order,
	RowIcon,
	rowClass,
} from "@/components/site/nav-row";
import { isActivePath } from "@/config/nav";
import { useHydrated } from "@/hooks/use-hydrated";
import { useSeasonDecor } from "@/hooks/use-seasonal-theme";
import {
	FESTIVE_NAV,
	type FestiveNavId,
	festiveNavAt,
} from "@/lib/festive-nav";

import { IntentLink } from "./intent-link";

const ICONS: Record<FestiveNavId, LucideIcon> = {
	advent: CalendarDaysIcon,
	"secret-santa": GiftIcon,
};

// The string of lights over the festive rows: as wide as the open rail
// (the closed rail clips it to its icon column), one bulb per swag.
const LIGHTS_WIDTH = 264;
const SPAN = 22;
const WIRE_Y = 3;
const SAG = 3;

/** A short string of TF2 Festivizer lights (holiday/tf2-lights.tsx). */
function Lights() {
	const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
	const spans = Math.ceil(LIGHTS_WIDTH / SPAN);
	let wire = `M 0 ${WIRE_Y}`;
	for (let i = 0; i < spans; i += 1) {
		const x = i * SPAN;
		wire += ` Q ${x + SPAN / 2} ${WIRE_Y + SAG * 2} ${x + SPAN} ${WIRE_Y}`;
	}
	const bulbs = Array.from({ length: spans }, (_, i) => ({
		angle: i % 2 ? 10 : -10,
		tone: tf2Tone(i),
		x: i * SPAN + SPAN / 2,
	}));
	return (
		<div
			aria-hidden="true"
			className="pointer-events-none h-4 overflow-hidden"
			data-season-decor=""
		>
			<svg
				aria-hidden="true"
				height="16"
				viewBox={`0 0 ${LIGHTS_WIDTH} 16`}
				width={LIGHTS_WIDTH}
			>
				<Tf2LightDefs id={id} />
				<Tf2Wire d={wire} width={1} />
				{bulbs.map((b) => (
					<Tf2Bulb
						angle={b.angle}
						id={id}
						key={b.x}
						size={2.3}
						tone={b.tone}
						x={b.x}
						y={WIRE_Y + SAG}
					/>
				))}
			</svg>
		</div>
	);
}

// Leaves of the wreath: a ring of short strokes, a darker ring under a
// lighter one, berries in threes and a bow at the bottom.
const BERRIES = [30, 150, 270].flatMap((deg) =>
	[-12, 0, 12].map((d) => {
		const a = ((deg + d) * Math.PI) / 180;
		const r = 15 + (d === 0 ? 2 : 0);
		return { x: 20 + r * Math.cos(a), y: 20 + r * Math.sin(a) };
	})
);

/** A wreath around a festive row's icon, with snow on its top. */
function Wreath() {
	return (
		<svg
			aria-hidden="true"
			className="pointer-events-none absolute top-1/2 left-1/2 size-10 -translate-x-1/2 -translate-y-1/2"
			data-season-decor=""
			viewBox="0 0 40 40"
		>
			<circle
				cx="20"
				cy="20"
				fill="none"
				r="15.5"
				stroke="var(--season-wreath)"
				strokeDasharray="3.2 1.6"
				strokeLinecap="round"
				strokeWidth="5"
			/>
			<circle
				cx="20"
				cy="20"
				fill="none"
				r="15.5"
				stroke="var(--season-wreath-hi)"
				strokeDasharray="2 2.8"
				strokeDashoffset="1.4"
				strokeLinecap="round"
				strokeWidth="2.6"
			/>
			{BERRIES.map((b) => (
				<circle
					cx={b.x.toFixed(2)}
					cy={b.y.toFixed(2)}
					fill="var(--season-hat)"
					key={`${b.x.toFixed(2)}-${b.y.toFixed(2)}`}
					r="1.3"
				/>
			))}
			{/* Snow resting on the top of the wreath */}
			<path
				d="M8.5 11.5 Q12 5.2 20 3.9 Q28 5.2 31.5 11.5 Q29 9.6 26.5 10.4 Q23.5 8.2 20 9.3 Q16.5 8.2 13.5 10.4 Q11 9.6 8.5 11.5 Z"
				fill="var(--season-snow-cap)"
			/>
			{/* The bow */}
			<path
				d="M20 35.5 L14.8 32.4 L15.4 38 Z M20 35.5 L25.2 32.4 L24.6 38 Z"
				fill="var(--season-hat)"
			/>
			<circle cx="20" cy="35.5" fill="var(--season-hat)" r="1.6" />
		</svg>
	);
}

function FestiveRow({
	id,
	decor,
	mode,
	onNavigate,
	pathname,
}: {
	id: FestiveNavId;
	decor: boolean;
	mode: Mode;
	onNavigate?: () => void;
	pathname: string;
}) {
	const rail = mode === "rail";
	const { href, title } = FESTIVE_NAV[id];
	const active = isActivePath(pathname, href);
	const glyph = (
		<span className="relative grid size-6 place-items-center">
			{decor ? <Wreath /> : null}
			<RowIcon active={active} icon={ICONS[id]} small={decor} />
		</span>
	);
	return (
		<li>
			<IntentLink
				aria-current={pathname === href ? "page" : undefined}
				className={cn(
					rowClass(mode),
					active && "font-bold",
					active && !rail && "bg-muted"
				)}
				data-active={active || undefined}
				href={href}
				onClick={onNavigate}
				style={rail ? order(0) : undefined}
				title={title}
			>
				<span className={rail ? ICON_BOX : "contents"}>{glyph}</span>
				<span className={label(mode)}>{title}</span>
			</IntentLink>
		</li>
	);
}

/**
 * Secret Santa and the Advent calendar above Home while they run (#1334),
 * every year by the date alone (lib/festive-nav.ts). Festive while the
 * Christmas look is on: a string of lights over them and a snowy wreath
 * round each icon; plain rows with the quiet look. They render after
 * hydration, so the server HTML stays the same whatever the date.
 */
export function FestiveNav({
	mode,
	onNavigate,
	pathname,
}: {
	mode: Mode;
	onNavigate?: () => void;
	pathname: string;
}) {
	const hydrated = useHydrated();
	const decor = useSeasonDecor() === "christmas";
	if (!hydrated) {
		return null;
	}
	const ids = festiveNavAt(Date.now());
	if (ids.length === 0) {
		return null;
	}
	return (
		<li className="mb-1" data-festive-nav="">
			{decor ? <Lights /> : null}
			<ul className="space-y-0.5">
				{ids.map((id) => (
					<FestiveRow
						decor={decor}
						id={id}
						key={id}
						mode={mode}
						onNavigate={onNavigate}
						pathname={pathname}
					/>
				))}
			</ul>
		</li>
	);
}
