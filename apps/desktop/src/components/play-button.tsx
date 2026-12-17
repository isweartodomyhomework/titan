import { PlayIcon, SquareIcon } from "lucide-react";

import { usePlay } from "../lib/game-run";

const TITLE =
	"block whitespace-nowrap font-display font-extrabold @max-[14.5rem]:text-base text-lg uppercase leading-none tracking-tight";
const BLOCK =
	"flex w-full items-center @max-[14.5rem]:gap-2.5 gap-3 rounded-2xl @max-[14.5rem]:px-3 px-4 py-3.5 text-left";

/**
 * The sidebar's one big button: PLAY starts TF2. While TF2 runs it is
 * PLAYING, with Stop beside the word, which closes the game like its X. The
 * tooltip says which TF2 this is; on touch, a press and hold shows it.
 */
export function PlayButton() {
	const { canStop, launch, launching, running, status, stop, stopping } =
		usePlay();
	if (!running) {
		return (
			<button
				className={`ln-play ${BLOCK}`}
				data-hold-tip=""
				disabled={launching}
				onClick={launch}
				title={status}
				type="button"
			>
				<span className="flex @max-[14.5rem]:size-8 size-9 shrink-0 items-center justify-center rounded-full bg-brand-foreground text-brand">
					<PlayIcon className="size-4 translate-x-px fill-current" />
				</span>
				<span className="min-w-0">
					<span className={TITLE}>Play</span>
					<span className="mt-1 block truncate text-[12px] opacity-80">
						Team Fortress 2
					</span>
				</span>
			</button>
		);
	}
	return (
		<div className={`ln-playing ${BLOCK}`}>
			<div className="min-w-0 flex-1" data-hold-tip="" title={status}>
				<span className={TITLE} role="status">
					{stopping ? "Closing" : "Playing"}
				</span>
				<span className="mt-1 block truncate text-[12px] text-muted-foreground">
					Team Fortress 2
				</span>
			</div>
			{canStop ? (
				<button
					className="ln-stop flex h-9 shrink-0 items-center gap-1.5 rounded-full @max-[14.5rem]:px-2.5 px-3 font-semibold text-[13px]"
					data-hold-tip=""
					disabled={stopping}
					onClick={stop}
					title="Closes TF2, like its X"
					type="button"
				>
					<SquareIcon aria-hidden="true" className="size-3 fill-current" />
					Stop
				</button>
			) : null}
		</div>
	);
}
