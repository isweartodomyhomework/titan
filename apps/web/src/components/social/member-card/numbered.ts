import type {
	MemberCardResponse,
	MemberFinish,
} from "@hype/contracts/member-card";

/** A card with its Titan 3 number (every player once the job has run). */
export type NumberedCard = MemberCardResponse & {
	finish: MemberFinish;
	number: number;
};

/** True once the player has a number: the hero shows the card chip. */
export const isNumbered = (
	card: MemberCardResponse | null | undefined
): card is NumberedCard =>
	typeof card?.number === "number" && typeof card.finish === "string";
