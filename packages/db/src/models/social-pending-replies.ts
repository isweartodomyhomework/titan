// Work package: social. (new, #788) Replies held for the post author's
// approval (services/social/pending-replies). Moved out of ./social.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const pendingReplySchema = new Schema(
	{
		authorId: { ref: "User", required: true, type: ObjectId },
		authorSteamId: { type: String },
		createdAt: { default: Date.now, type: Date },
		message: { default: "", type: String },
		postId: { ref: "Post", required: true, type: ObjectId },
		/** A reply to a comment: the top-level comment it goes under. */
		replyToId: { ref: "Comment", type: ObjectId },
	},
	{ collection: "social_pending_replies", versionKey: false }
);
// A post's held replies, oldest first; a writer's own (account data).
pendingReplySchema.index({ postId: 1, createdAt: 1 });
pendingReplySchema.index({ authorId: 1 });

export const PendingReplyModel = defineModel(
	"PendingReply",
	pendingReplySchema
);
export type PendingReply = InferSchemaType<typeof pendingReplySchema>;
