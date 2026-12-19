// #767: the owner (root) is shown as "Admin" everywhere, but only the label is
// shared. These checks pin that the owner-only rights did not move to admins:
// the badge kind, the role rank and the Better Auth statements stay apart.
// The route-by-route gates are pinned by authz/matrix.test.ts.
import { describe, expect, test } from "bun:test";

import { roles } from "@hype/auth/lib/roles";
import { hasRole, outranks } from "@hype/auth/role-rank";
import { ROLE_MARKS, staffBadgeLabel } from "@hype/contracts/role-marks";

import { USER_BADGE_LABELS, userBadge } from "./badges";

describe("owner shown as Admin (#767)", () => {
	test("the owner and admins share the Admin label and mark", () => {
		expect(USER_BADGE_LABELS.root).toBe("Admin");
		expect(USER_BADGE_LABELS.admin).toBe("Admin");
		expect(staffBadgeLabel("root")).toBe(USER_BADGE_LABELS.root);
		expect(ROLE_MARKS.admin.label).toBe("Admin");
		for (const label of Object.values(USER_BADGE_LABELS)) {
			expect(label).not.toContain("Chief");
		}
	});

	test("the badge kind still tells the owner apart", () => {
		expect(userBadge("root", null)).toBe("root");
		expect(userBadge("admin", null)).toBe("admin");
		expect(userBadge("user,root", null)).toBe("root");
	});

	test("admins do not reach the owner rank", () => {
		expect(hasRole("admin", "root")).toBe(false);
		expect(hasRole("admin,mod", "root")).toBe(false);
		expect(hasRole("root", "root")).toBe(true);
		expect(outranks("root", "admin")).toBe(true);
		expect(outranks("admin", "root")).toBe(false);
	});

	test("owner-only auth statements stay with the owner", () => {
		const ownerOnly = [
			"set-role",
			"impersonate",
			"delete",
			"set-password",
		] as const;
		for (const action of ownerOnly) {
			expect(roles.admin.authorize({ user: [action] }).success).toBe(false);
			expect(roles.root.authorize({ user: [action] }).success).toBe(true);
		}
		expect(roles.admin.authorize({ user: ["ban"] }).success).toBe(true);
		expect(roles.admin.authorize({ session: ["revoke"] }).success).toBe(true);
	});
});
