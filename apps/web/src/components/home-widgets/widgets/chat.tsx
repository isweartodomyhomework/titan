"use client";

import { MessagesSquareIcon } from "lucide-react";

import { MiniChat } from "@/components/chat/mini-chat";
import { SteamSignInButton } from "@/components/site/steam-sign-in-button";

import { useHomeWidgets } from "../home-widgets-provider";
import { WidgetButton, WidgetCard, WidgetThumb } from "../widget-card";
import { useWidgetRoomy } from "../widget-roomy";

/**
 * The home page's mini chat as a widget (#1334): players move or hide it
 * like the others. Signed out, a sign-in card (chat reads need an account).
 * In the Panel drawer below `xl` the 440px chat does not fit, so a short
 * card opens the full chat page instead.
 */
export function ChatWidget() {
	const { signedIn } = useHomeWidgets();
	const roomy = useWidgetRoomy();
	if (!signedIn) {
		return (
			<WidgetCard title="Chat">
				<p className="mb-3 text-muted-foreground text-sm">
					Sign in to read the chat and talk to players on every server.
				</p>
				<SteamSignInButton className="w-full rounded-full" size="default" />
			</WidgetCard>
		);
	}
	if (roomy) {
		return (
			<WidgetCard title="Chat">
				<div className="flex items-center gap-3">
					<WidgetThumb icon={MessagesSquareIcon} />
					<p className="min-w-0 flex-1 text-muted-foreground text-sm">
						Talk to players on every server.
					</p>
					<WidgetButton href="/chat">Open chat</WidgetButton>
				</div>
			</WidgetCard>
		);
	}
	return <MiniChat />;
}
