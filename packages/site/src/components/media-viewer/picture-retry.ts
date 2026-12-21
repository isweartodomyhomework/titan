import { buttonVariants } from "@hype/ui/components/button";
import { cn } from "@hype/ui/lib/utils";

/** The retry button of a picture that failed, by its picture. */
const retries = new WeakMap<HTMLImageElement, HTMLButtonElement>();

export const RETRY_LABEL = "Picture didn't load. Try again";
const HIDDEN_SPOILER = '.spoiler:not([aria-expanded="true"])';

function setLoading(button: HTMLButtonElement, loading: boolean) {
	button.textContent = loading ? "Loading picture" : RETRY_LABEL;
	button.setAttribute("aria-disabled", String(loading));
}

/**
 * Puts a retry button where a failed picture was, so the post never looks
 * empty (#743). A retry that fails too brings the button back. Plain DOM: the
 * picture sits in server HTML, outside React.
 */
export function offerRetry(img: HTMLImageElement) {
	const shown = retries.get(img);
	if (shown) {
		setLoading(shown, false);
		return;
	}
	const button = img.ownerDocument.createElement("button");
	button.type = "button";
	button.className = cn(
		buttonVariants({ size: "sm", variant: "outline" }),
		"my-1"
	);
	setLoading(button, false);
	button.addEventListener("click", (event) => {
		// A press on a hidden spoiler only reveals it (site/spoiler-html).
		if (button.closest(HIDDEN_SPOILER)) {
			return;
		}
		// Not a press on the post or the spoiler around it.
		event.preventDefault();
		event.stopPropagation();
		const src = img.getAttribute("src");
		if (!src || button.getAttribute("aria-disabled") === "true") {
			return;
		}
		setLoading(button, true);
		// A hidden lazy picture never starts to load.
		img.loading = "eager";
		img.setAttribute("src", src);
	});
	retries.set(img, button);
	// Beside a link around the picture, not in it.
	(img.closest("a") ?? img).after(button);
}

/** The picture is back, or its post goes away: no button for it any more. */
export function dropRetry(img: HTMLImageElement) {
	retries.get(img)?.remove();
	retries.delete(img);
}
