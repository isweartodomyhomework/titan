"use client";

// The sound of a sound item (Battle Call, Death Cry, REM...): play and stop,
// its waveform filling as it plays, and its length. Plays the real file the
// game plays (lib/item-sounds.ts). One sound at a time on the whole page
// (lib/audio/item-sound-player.ts). Drawn on the game's dark panel. A voice
// pack shows its classes: picking one plays that class's line, and each
// press of play moves on to the class's next line, as the game picks one.
import { cn } from "@hype/ui/lib/utils";
import { LoaderCircleIcon, PlayIcon, SquareIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

import {
	type LoadedSound,
	loadSound,
	playerServerSnapshot,
	playerSnapshot,
	playerTime,
	playSound,
	stopSound,
	subscribePlayer,
	WAVEFORM_BARS,
} from "@/lib/audio/item-sound-player";
import {
	type ItemSound,
	itemSoundUrls,
	type SoundClipUrls,
} from "@/lib/item-sounds";

const clock = (seconds: number) => {
	const s = Math.max(0, Math.round(seconds));
	return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Progress 0..1 of the sound that plays now, redrawn every frame. */
function useProgress(playing: boolean, duration: number): number {
	const [progress, setProgress] = useState(0);
	useEffect(() => {
		if (!(playing && duration > 0)) {
			setProgress(0);
			return;
		}
		let frame = 0;
		const tick = () => {
			setProgress(Math.min(1, playerTime() / duration));
			frame = requestAnimationFrame(tick);
		};
		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	}, [playing, duration]);
	return progress;
}

const FLAT_PEAKS = new Float32Array(WAVEFORM_BARS).fill(0.12);

function soundStatus(
	failed: boolean,
	loaded: LoadedSound | null,
	playing: boolean,
	progress: number
): string {
	if (failed) {
		return "Could not load the sound";
	}
	if (!loaded) {
		return "Loading";
	}
	return playing
		? `${clock(progress * loaded.duration)} / ${clock(loaded.duration)}`
		: clock(loaded.duration);
}

function SoundIcon({
	starting,
	playing,
}: {
	starting: boolean;
	playing: boolean;
}) {
	if (starting) {
		return <LoaderCircleIcon aria-hidden className="size-4 animate-spin" />;
	}
	if (playing) {
		return <SquareIcon aria-hidden className="size-3.5 fill-current" />;
	}
	return <PlayIcon aria-hidden className="ml-0.5 size-4 fill-current" />;
}

/** A pack's class buttons and which of the class's lines plays next. */
function PackLines({
	groups,
	group,
	line,
	lines,
	onPick,
}: {
	groups: SoundClipUrls[];
	group: number;
	line: number;
	lines: number;
	onPick: (index: number) => void;
}) {
	if (groups.length < 2 && lines < 2) {
		return null;
	}
	return (
		<div className="item-sound-lines">
			{groups.length > 1 ? (
				// biome-ignore lint/a11y/useSemanticElements: a row of toggle buttons, not a form field set
				<div aria-label="Class" className="item-sound-classes" role="group">
					{groups.map((g, i) => (
						<button
							aria-pressed={i === group}
							className="item-sound-class"
							key={g.label}
							onClick={() => onPick(i)}
							type="button"
						>
							{g.label}
						</button>
					))}
				</div>
			) : null}
			{lines > 1 ? (
				<span className="item-sound-line">
					Line {line + 1} of {lines}
				</span>
			) : null}
		</div>
	);
}

export function SoundPreview({
	sound,
	name,
	accent,
	className,
}: {
	sound: ItemSound;
	/** Item name, for the button's label. */
	name: string;
	/** Colour of the part already played (the item's quality colour). */
	accent: string;
	className?: string;
}) {
	const player = useSyncExternalStore(
		subscribePlayer,
		playerSnapshot,
		playerServerSnapshot
	);
	const [loaded, setLoaded] = useState<LoadedSound | null>(null);
	const [failed, setFailed] = useState(false);
	const [starting, setStarting] = useState(false);
	const [group, setGroup] = useState(0);
	const [line, setLine] = useState(0);
	/** Whether the current line was played: the next press moves on. */
	const [heard, setHeard] = useState(false);
	const groups = sound.clips;
	const urls = groups?.[group]?.urls ?? [sound.url];
	const url = urls[line] ?? sound.url;
	const allUrls = itemSoundUrls(sound);
	const playing = player.playing !== null && allUrls.includes(player.playing);

	// Another item: back to its first line.
	// biome-ignore lint/correctness/useExhaustiveDependencies: reset when the item changes
	useEffect(() => {
		setGroup(0);
		setLine(0);
		setHeard(false);
	}, [sound.url]);

	useEffect(() => {
		let live = true;
		setFailed(false);
		loadSound(url)
			.then((next) => {
				if (live) {
					setLoaded(next);
				}
			})
			.catch(() => {
				if (live) {
					setFailed(true);
				}
			});
		return () => {
			live = false;
		};
	}, [url]);

	// The card closing (or moving on to another item) stops its sound: with
	// the card gone there would be no button left to stop it.
	const urlsKey = allUrls.join(" ");
	useEffect(
		() => () => {
			const now = playerSnapshot().playing;
			if (now && urlsKey.split(" ").includes(now)) {
				stopSound();
			}
		},
		[urlsKey]
	);

	const duration = loaded?.duration ?? 0;
	const progress = useProgress(playing, duration);
	const peaks = loaded?.peaks ?? FLAT_PEAKS;
	const played = Math.round(progress * WAVEFORM_BARS);

	const start = async (next: string) => {
		setStarting(true);
		try {
			setHeard(true);
			await playSound(next);
			setFailed(false);
		} catch {
			setFailed(true);
		} finally {
			setStarting(false);
		}
	};

	const toggle = () => {
		if (playing) {
			stopSound();
			return;
		}
		let next = line;
		if (heard && urls.length > 1) {
			next = (line + 1) % urls.length;
			setLine(next);
		}
		start(urls[next] ?? url);
	};

	const pick = (index: number) => {
		setGroup(index);
		setLine(0);
		const first = groups?.[index]?.urls[0];
		if (first) {
			start(first);
		}
	};

	const status = soundStatus(failed, loaded, playing, progress);

	const controls = (
		<div className="flex items-center gap-2.5">
			<button
				aria-label={playing ? `Stop ${name}` : `Play ${name}`}
				className="item-sound-button"
				disabled={failed && !loaded}
				onClick={toggle}
				type="button"
			>
				<SoundIcon playing={playing} starting={starting} />
			</button>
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
			<span className="item-sound-time">{status}</span>
			{sound.loopSeconds ? (
				<span className="sr-only">
					Loops every {sound.loopSeconds} seconds in game.
				</span>
			) : null}
		</div>
	);

	return (
		<div
			className={cn("item-sound", className)}
			data-playing={playing ? "" : undefined}
		>
			{controls}
			{groups ? (
				<PackLines
					group={group}
					groups={groups}
					line={line}
					lines={urls.length}
					onPick={pick}
				/>
			) : null}
		</div>
	);
}
