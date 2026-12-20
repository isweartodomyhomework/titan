"use client";

// The sound player's waveform as its timeline (issue #974): the played part
// in the item's colour, and a slider to jump with. Press or drag anywhere on
// it (mouse, touch or pen); the playhead follows the drag and the sound goes
// on from where it is let go. Focused, Left and Right jump 5 seconds, Home
// and End to the start and the end, and Space plays or pauses.
import { type KeyboardEvent, type PointerEvent, useRef, useState } from "react";

import { WAVEFORM_BARS } from "@/lib/audio/item-sound-player";

/** How far Left and Right jump, in seconds. */
export const SEEK_STEP = 5;

export const clock = (seconds: number) => {
	const s = Math.max(0, Math.round(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** The share 0..1 of the width a pointer is at. */
function shareAt(event: PointerEvent<HTMLElement>): number {
	const rect = event.currentTarget.getBoundingClientRect();
	if (rect.width <= 0) {
		return 0;
	}
	return Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
}

export function SoundScrubber({
	accent,
	duration,
	label,
	onSeek,
	onTogglePlay,
	peaks,
	position,
}: {
	accent: string;
	/** Seconds; 0 while the sound is not loaded, which disables it. */
	duration: number;
	label: string;
	/** A jump to `seconds`; `via`: a press or drag, or a key. */
	onSeek: (seconds: number, via: "key" | "pointer") => void;
	onTogglePlay: () => void;
	/** 0..1 loudness of each bar. */
	peaks: Float32Array;
	/** Seconds in that show as played: where it plays or was paused, else null. */
	position: number | null;
}) {
	/** Seconds the drag is at, while the pointer is down. */
	const [dragAt, setDragAt] = useState<number | null>(null);
	const held = useRef<boolean>(false);
	const disabled = duration <= 0;
	const at = dragAt ?? position ?? 0;
	const share = disabled ? 0 : Math.min(1, at / duration);
	const played = Math.round(share * WAVEFORM_BARS);
	const showHead = dragAt !== null || position !== null;

	const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
		if (disabled || event.button !== 0) {
			return;
		}
		held.current = true;
		event.currentTarget.setPointerCapture(event.pointerId);
		setDragAt(shareAt(event) * duration);
	};

	const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
		if (held.current) {
			setDragAt(shareAt(event) * duration);
		}
	};

	const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
		if (!held.current) {
			return;
		}
		held.current = false;
		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId);
		}
		setDragAt(null);
		onSeek(shareAt(event) * duration, "pointer");
	};

	const onPointerCancel = () => {
		held.current = false;
		setDragAt(null);
	};

	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.key === " ") {
			event.preventDefault();
			onTogglePlay();
			return;
		}
		if (disabled) {
			return;
		}
		const jumps: Record<string, number> = {
			ArrowDown: at - SEEK_STEP,
			ArrowLeft: at - SEEK_STEP,
			ArrowRight: at + SEEK_STEP,
			ArrowUp: at + SEEK_STEP,
			End: duration,
			Home: 0,
		};
		const target = jumps[event.key];
		if (target === undefined) {
			return;
		}
		event.preventDefault();
		onSeek(Math.min(duration, Math.max(0, target)), "key");
	};

	return (
		<div
			aria-disabled={disabled}
			aria-label={label}
			aria-valuemax={Math.round(duration)}
			aria-valuemin={0}
			aria-valuenow={Math.round(at)}
			aria-valuetext={`${clock(at)} of ${clock(duration)}`}
			className="item-sound-scrub"
			data-dragging={dragAt === null ? undefined : ""}
			onKeyDown={onKeyDown}
			onPointerCancel={onPointerCancel}
			onPointerDown={onPointerDown}
			onPointerMove={onPointerMove}
			onPointerUp={onPointerUp}
			role="slider"
			tabIndex={disabled ? -1 : 0}
		>
			<span aria-hidden className="item-sound-wave">
				{Array.from(peaks, (peak, i) => (
					<span
						data-played={i < played ? "" : undefined}
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed bars of one waveform
						key={i}
						style={{
							backgroundColor: i < played ? accent : undefined,
							height: `${Math.max(10, Math.round(peak * 100))}%`,
						}}
					/>
				))}
			</span>
			{showHead ? (
				<span
					aria-hidden
					className="item-sound-head"
					style={{ left: `${share * 100}%` }}
				/>
			) : null}
		</div>
	);
}
