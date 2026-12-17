// Discord and GitHub are linked for the account id and the username only.
// Nothing reads a provider token after the link, so none is stored: the
// account hooks (index.ts) pass every new or changed row through here.

/** The token fields Better Auth fills on an account row. */
export const OAUTH_TOKEN_FIELDS = [
	"accessToken",
	"accessTokenExpiresAt",
	"idToken",
	"refreshToken",
	"refreshTokenExpiresAt",
] as const;

type TokenField = (typeof OAUTH_TOKEN_FIELDS)[number];

/**
 * What to merge over an account write so that it stores no provider token.
 * A new row (`all`) gets every token field empty; an update only the token
 * fields it carries, so a row that already exists is otherwise left alone.
 */
export function withoutOAuthTokens(
	data: Record<string, unknown>,
	all: boolean
): Partial<Record<TokenField, null>> {
	const cleared: Partial<Record<TokenField, null>> = {};
	for (const field of OAUTH_TOKEN_FIELDS) {
		if (all || field in data) {
			cleared[field] = null;
		}
	}
	return cleared;
}
