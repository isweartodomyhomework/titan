"use client";

import type { PostGuild } from "@hype/contracts/guild-social";
import { Button } from "@hype/ui/components/button";
import { ToggleGroup, ToggleGroupItem } from "@hype/ui/components/toggle-group";
import { useMutation } from "@tanstack/react-query";
import { GlobeIcon, LockIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { AuthorAvatar } from "@/components/social/author";
import { POST_MAX_LENGTH } from "@/components/social/composer";
import { errorToast, rewardToast } from "@/components/social/feedback";
import { MarkdownEditor } from "@/components/social/markdown-editor";
import {
	rulesAgreementDue,
	rulesAgreementKey,
} from "@/components/social/posting-rules-key";
import type { DailyReward, FeedPost } from "@/components/social/types";
import { useInvalidateMe, useMe } from "@/hooks/use-me";
import { useStoredValue } from "@/hooks/use-stored-value";
import { api } from "@/lib/api-client";
import { useAttemptKey } from "@/lib/attempt-keys";
import { toast } from "@/lib/toast";

/** A feed post as the guild page reads it. */
export type GuildFeedPost = FeedPost & {
	canPin: boolean;
	canRemove: boolean;
	guild: PostGuild | null;
};

/* Shown about once a week, so the rules dialog is a chunk of its own. */
const PostingRulesDialog = dynamic(
	() =>
		import("@/components/social/posting-rules").then(
			(m) => m.PostingRulesDialog
		),
	{ ssr: false }
);

const AUDIENCE_HELP = {
	everyone: "Also shows in the main activity feed",
	guild: "Members of the guild and Titan staff",
} as const;
type Audience = keyof typeof AUDIENCE_HELP;

/** Who can read the post being written. */
function AudienceToggle({
	onChange,
	value,
}: {
	onChange: (next: Audience) => void;
	value: Audience;
}) {
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-2">
			<ToggleGroup
				aria-label="Who can read it"
				onValueChange={([next]) => {
					if (next) {
						onChange(next as Audience);
					}
				}}
				size="sm"
				spacing={1}
				value={[value]}
			>
				<ToggleGroupItem value="guild">
					<LockIcon /> Guild only
				</ToggleGroupItem>
				<ToggleGroupItem value="everyone">
					<GlobeIcon /> Everyone
				</ToggleGroupItem>
			</ToggleGroup>
			<p
				aria-live="polite"
				className="text-muted-foreground text-xs"
				role="status"
			>
				{AUDIENCE_HELP[value]}
			</p>
		</div>
	);
}

/** Write on the guild's page: the feed's editor and rules, and who may read it. */
export function GuildComposer({
	onPosted,
	path,
}: {
	onPosted: (post: GuildFeedPost) => void;
	/** The guild's posts endpoint. */
	path: string;
}) {
	const me = useMe();
	const invalidateMe = useInvalidateMe();
	const [content, setContent] = useState("");
	const [audience, setAudience] = useState<Audience>("guild");
	const [editorKey, setEditorKey] = useState(0);
	const [rulesOpen, setRulesOpen] = useState(false);
	const [rulesMounted, setRulesMounted] = useState(false);
	const [agreedAt, setAgreedAt] = useStoredValue(
		rulesAgreementKey(me.data?.user.id ?? "guest")
	);
	const attempt = useAttemptKey();
	const body = { content, guildOnly: audience === "guild" };
	const clear = () => {
		setContent("");
		setEditorKey((k) => k + 1);
	};
	const create = useMutation({
		mutationFn: () =>
			api.post<{ post: GuildFeedPost; reward: DailyReward | null }>(
				path,
				body,
				{ idempotencyKey: attempt.keyFor(body) }
			),
		onError: (error) => errorToast(error, "Could not add your post."),
		onSuccess: ({ post, reward }) => {
			attempt.reset();
			clear();
			onPosted(post);
			toast.success("Posted");
			rewardToast(reward);
			if (reward) {
				invalidateMe();
			}
		},
	});

	if (!me.data) {
		return null;
	}
	const submit = () => {
		if (rulesAgreementDue(agreedAt, Date.now())) {
			setRulesMounted(true);
			setRulesOpen(true);
		} else {
			create.mutate();
		}
	};

	return (
		<div className="mx-4 mb-3 flex gap-3 rounded-2xl bg-muted/60 p-3">
			<AuthorAvatar
				author={{
					avatar: me.data.profile?.avatar || me.data.user.image || "",
					name: me.data.user.name,
					plus: false,
				}}
				size="lg"
			/>
			<div className="min-w-0 flex-1">
				<MarkdownEditor
					actions={
						<>
							{content ? (
								<Button onClick={clear} size="sm" variant="ghost">
									Cancel
								</Button>
							) : null}
							{/* The feed composer's Post button: white on the darker accent. */}
							<Button
								className="rounded-full bg-[color-mix(in_oklch,var(--brand),black_40%)] px-5 font-bold text-white hover:bg-[color-mix(in_oklch,var(--brand),black_48%)]"
								disabled={!content.trim() || create.isPending}
								onClick={submit}
							>
								Post
							</Button>
						</>
					}
					key={editorKey}
					maxLength={POST_MAX_LENGTH}
					minimal
					onChange={setContent}
					placeholder="Write to your guild. Mention players with @username"
					rows={1}
					value={content}
				/>
				<AudienceToggle onChange={setAudience} value={audience} />
			</div>
			{rulesMounted ? (
				<PostingRulesDialog
					onAccept={() => {
						setAgreedAt(String(Date.now()));
						create.mutate();
					}}
					onOpenChange={setRulesOpen}
					open={rulesOpen}
					pending={create.isPending}
				/>
			) : null}
		</div>
	);
}
