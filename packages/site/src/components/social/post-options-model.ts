// Post options (#788) that composers need before the options panel loads:
// the settings shape and its default. The panel itself (post-options.tsx)
// loads on demand.
import type { ReplyAudience } from "@hype/contracts/social";

export interface ReplySettings {
	approveReplies: boolean;
	replyAudience: ReplyAudience;
}

export const DEFAULT_REPLY_SETTINGS: ReplySettings = {
	approveReplies: false,
	replyAudience: "anyone",
};

/** Who reads the post: shown only where the writer has a choice. */
export interface AudienceChoice<T extends string> {
	onChange: (next: T) => void;
	options: readonly { label: string; value: T }[];
	value: T;
}
