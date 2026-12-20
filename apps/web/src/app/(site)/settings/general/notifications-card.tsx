"use client";

import type { NotificationPreferences } from "@hype/contracts/push";
import { Switch } from "@hype/ui/components/switch";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SettingRow, SettingsCard } from "@/components/core/setting-controls";
import {
	errorMessage,
	SETTINGS_QUERY_KEY,
} from "@/components/core/use-settings";
import { api } from "@/lib/api-client";
import { toast } from "@/lib/toast";

const PREFS_QUERY_KEY = [...SETTINGS_QUERY_KEY, "notifications"] as const;
const PATH = "/api/core/settings/notifications";

/**
 * Settings → General → Notifications: the "Event starting soon" reminder
 * (push-event-reminders job, 30 minutes before an event you answered Going or
 * Maybe). Off means no reminder at all, in the inbox or as a push. The same
 * switch is in the app's notification settings.
 */
export function NotificationsCard() {
	const queryClient = useQueryClient();
	const prefs = useQuery({
		queryFn: () => api.get<NotificationPreferences>(PATH),
		queryKey: PREFS_QUERY_KEY,
	});
	const save = useMutation({
		mutationFn: (eventReminders: boolean) =>
			api.patch<NotificationPreferences>(PATH, { eventReminders }),
		onError: (error) => toast.error(errorMessage(error)),
		onSuccess: (next) => queryClient.setQueryData(PREFS_QUERY_KEY, next),
	});
	const { data } = prefs;
	if (!data) {
		return null;
	}
	const on = save.isPending
		? (save.variables ?? data.eventReminders)
		: data.eventReminders;
	return (
		<SettingsCard
			description="What the site tells you about, in your notifications and as a push on the app."
			id="notifications"
			title="Notifications"
		>
			<SettingRow
				description="A notification 30 minutes before an event you answered Going or Maybe."
				id="setting-event-reminders"
				label="Event reminders"
			>
				<Switch
					aria-label="Event reminders"
					checked={on}
					disabled={save.isPending}
					onCheckedChange={(next) => save.mutate(next)}
				/>
			</SettingRow>
		</SettingsCard>
	);
}
