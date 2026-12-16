/**
 * Titan Desktop shows pages of this site inside its window and sets this
 * cookie there (`apps/desktop/src-tauri/src/site_view.rs`). The launcher has
 * its own navigation, so the site leaves out its rail, phone bar and footer.
 */
const SHELL_COOKIE = "titan_shell";

export const inLauncher = (cookies: {
	get: (name: string) => { value: string } | undefined;
}) => cookies.get(SHELL_COOKIE)?.value === "launcher";
