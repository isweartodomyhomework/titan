"use client";

import type {
	HostBackupList,
	HostConsole,
	HostFileList,
	HostStatus,
	ServerHostList,
} from "@hype/contracts/staff-server-hosts";
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import type { Route } from "next";

import { api } from "@/lib/api-client";
import { livePoll } from "@/lib/query-policy";

export const HOSTS_API = "/api/servers/admin/hosts";
export const HOSTS_HREF = "/admin/servers/hosts" satisfies Route;
export const hostHref = (id: string) => `${HOSTS_HREF}/${id}` as Route;
export const hostApi = (id: string, path = "") => `${HOSTS_API}/${id}${path}`;

const HOSTS_KEY = ["servers", "admin", "hosts"] as const;
/** Power state and resource use move on their own: read them again often. */
const STATUS_POLL_MS = 15_000;
const CONSOLE_POLL_MS = 5000;

export const hostListQuery = queryOptions({
	queryFn: () => api.get<ServerHostList>(HOSTS_API),
	queryKey: [...HOSTS_KEY, "list"],
});

export const hostStatusQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<HostStatus>(hostApi(id)),
		queryKey: [...HOSTS_KEY, "status", id],
		refetchInterval: livePoll(STATUS_POLL_MS),
		retry: false,
	});

export const hostConsoleQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<HostConsole>(hostApi(id, "/console")),
		queryKey: [...HOSTS_KEY, "console", id],
		refetchInterval: livePoll(CONSOLE_POLL_MS),
		retry: false,
	});

export const hostFilesQuery = (id: string, path: string) =>
	queryOptions({
		queryFn: () => api.get<HostFileList>(hostApi(id, "/files"), { path }),
		queryKey: [...HOSTS_KEY, "files", id, path],
		retry: false,
	});

export const hostBackupsQuery = (id: string) =>
	queryOptions({
		queryFn: () => api.get<HostBackupList>(hostApi(id, "/backups")),
		queryKey: [...HOSTS_KEY, "backups", id],
		retry: false,
	});

/** Read a server's answers again after a change: one part, or all of them. */
export function useRefreshHost(id: string) {
	const queryClient = useQueryClient();
	return (part?: "backups" | "console" | "files" | "status") =>
		queryClient.invalidateQueries({
			queryKey: part ? [...HOSTS_KEY, part, id] : HOSTS_KEY,
		});
}
