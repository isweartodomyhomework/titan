"use client";

import { Settings2Icon, VolumeXIcon } from "lucide-react";

import type { MenuAction } from "@/components/core/action-menu";
import { useMuteBot } from "./news-data";
import { useNewsLinks } from "./news-links";
import type { NewsBotSummary } from "./types";

/**
 * What a news post adds to the post menu, for a signed-in player: mute this
 * one bot, or go to the setting that hides all news. None without a bot.
 */
export function useNewsMenuActions(bot: NewsBotSummary | null): MenuAction[] {
	const links = useNewsLinks();
	const mute = useMuteBot();
	if (!bot) {
		return [];
	}
	return [
		{
			disabled: mute.isPending,
			icon: <VolumeXIcon />,
			id: "mute",
			label: `Mute ${bot.name}`,
			onSelect: () => mute.mutate({ bot, muted: true }),
			section: true,
		},
		{
			href: links.settings,
			icon: <Settings2Icon />,
			id: "news-settings",
			label: "News settings",
		},
	];
}
