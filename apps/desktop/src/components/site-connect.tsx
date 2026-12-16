/**
 * "Connect" on a titan.tf page inside the launcher (pages/site.tsx). A link
 * on a page can name any address, so only a server in the live list is joined
 * at once; for another one the player is asked first.
 */
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@hype/ui/components/alert-dialog";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";

import { keys, useCommand, useEvent } from "../lib/queries";
import { isListedAddress } from "../lib/servers";
import { call } from "../lib/tauri";

export function SiteConnect() {
	const client = useQueryClient();
	const { mutate: connect } = useCommand("connect_server");
	const [address, setAddress] = useState("");
	const [open, setOpen] = useState(false);

	const onConnect = useCallback(
		async (asked: string) => {
			const servers = await client
				.fetchQuery({
					queryFn: () => call("list_servers"),
					queryKey: keys.servers,
					staleTime: 60_000,
				})
				.catch(() => []);
			if (isListedAddress(servers, asked)) {
				connect({ address: asked });
			} else {
				setAddress(asked);
				setOpen(true);
			}
		},
		[client, connect]
	);
	useEvent("site://connect", onConnect);

	return (
		<AlertDialog onOpenChange={setOpen} open={open}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>Join this server?</AlertDialogTitle>
					<AlertDialogDescription>
						A link on the page wants to connect you to{" "}
						<span className="break-all font-medium text-foreground">
							{address}
						</span>
						, which isn't in the Titan server list. Join only if you trust it.
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>Don't join</AlertDialogCancel>
					<AlertDialogAction
						onClick={() => {
							setOpen(false);
							connect({ address });
						}}
					>
						Join
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
