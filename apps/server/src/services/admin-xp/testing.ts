// Prepared users for the admin XP suites (#1164). Written with the driver,
// so every field is exactly the one given.
import { mongoose, UserModel } from "@hype/db";

export interface XpUser {
	id: string;
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

let seq = 0;

/** A user with `role` ("user", "mod", "admin", "root"). */
export async function makeXpUser(role = "user"): Promise<XpUser> {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(76_561_198_430_000_000n + BigInt(seq));
	await UserModel.collection.insertOne({
		_id: userId,
		createdAt: new Date(),
		email: `xp-${seq}@example.test`,
		emailVerified: false,
		name: `xp-${seq}`,
		role,
		steamId,
		updatedAt: new Date(),
	});
	return { id: String(userId), steamId, userId };
}
