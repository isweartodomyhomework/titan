"use client";

import { parseConfigText } from "@hype/contracts/staff-server-config-text";
import type { ConfigPart } from "@hype/contracts/staff-server-configs";
import { Button } from "@hype/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@hype/ui/components/dialog";
import { Field, FieldLabel } from "@hype/ui/components/field";
import { Textarea } from "@hype/ui/components/textarea";
import { useMemo, useState } from "react";

import { countLabel } from "@/lib/format";

/** A pasted file is read here, in the browser; it is never sent as it is. */
const TEXT_MAX = 100_000;
const SKIPPED_SHOWN = 8;

/** Read a server's `.cfg` file and add its plugins and settings to a level. */
export function ImportCfgDialog({
	open,
	onOpenChange,
	target,
	onAdd,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	/** Where they go, in words: "this pack", "vsh_military_area". */
	target: string;
	onAdd: (part: ConfigPart) => void;
}) {
	const [text, setText] = useState("");
	const parsed = useMemo(() => parseConfigText(text), [text]);
	const found = parsed.plugins.length + parsed.settings.length;
	const close = (next: boolean) => {
		if (!next) {
			setText("");
		}
		onOpenChange(next);
	};
	return (
		<Dialog onOpenChange={close} open={open}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>Read a .cfg file</DialogTitle>
					<DialogDescription>
						Paste a server config, such as a file from map-cfg. Its plugins and
						settings are added to {target}. Nothing is saved until you press
						Save.
					</DialogDescription>
				</DialogHeader>
				<Field>
					<FieldLabel htmlFor="cfg-text">The file</FieldLabel>
					<Textarea
						className="max-h-[40dvh] font-mono text-xs"
						id="cfg-text"
						maxLength={TEXT_MAX}
						onChange={(e) => setText(e.target.value)}
						placeholder={
							'mp_timelimit "30"\nsm plugins load disabled/prophunt/prophunt'
						}
						rows={8}
						spellCheck={false}
						value={text}
					/>
				</Field>
				{text.trim() ? (
					<div aria-live="polite" className="space-y-1 text-sm" role="status">
						<p>
							Found {countLabel(parsed.plugins.length, "plugin")} and{" "}
							{countLabel(parsed.settings.length, "setting")}.
							{parsed.skipped.length > 0
								? ` ${countLabel(parsed.skipped.length, "line")} left out:`
								: ""}
						</p>
						{parsed.skipped.length > 0 ? (
							<ul className="max-h-32 overflow-y-auto rounded-lg bg-tint px-3 py-1.5 font-mono text-muted-foreground text-xs">
								{parsed.skipped.slice(0, SKIPPED_SHOWN).map((line, i) => (
									// biome-ignore lint/suspicious/noArrayIndexKey: lines can repeat
									<li className="break-all" key={i}>
										{line}
									</li>
								))}
								{parsed.skipped.length > SKIPPED_SHOWN ? (
									<li>
										and{" "}
										{countLabel(
											parsed.skipped.length - SKIPPED_SHOWN,
											"more line"
										)}
									</li>
								) : null}
							</ul>
						) : null}
						{parsed.skipped.length > 0 ? (
							<p className="text-muted-foreground text-xs">
								Commands, secrets and other files (exec) are never copied.
							</p>
						) : null}
					</div>
				) : null}
				<DialogFooter>
					<Button onClick={() => close(false)} variant="outline">
						Cancel
					</Button>
					<Button
						disabled={found === 0}
						onClick={() => {
							onAdd({ plugins: parsed.plugins, settings: parsed.settings });
							close(false);
						}}
					>
						Add {found > 0 ? countLabel(found, "line") : ""}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
