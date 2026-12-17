// The picture button of the phone comment box is there only while uploads are
// on; the other composers keep theirs for links.
import { describe, expect, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { PicturePopover } from "@/components/core/rich-editor/picture-popover";
import { PictureSources } from "@/components/core/rich-editor/picture-sources";
import { mediaUploadStatusQuery } from "@/lib/media-upload";

function render(enabled: boolean | undefined, uploadsOnly: boolean) {
	const client = new QueryClient();
	if (enabled !== undefined) {
		client.setQueryData(mediaUploadStatusQuery.queryKey, {
			enabled,
			limits: { animatedBytes: 1, perDay: 1, perHour: 1, stillBytes: 1 },
		});
	}
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<PicturePopover
				onPick={() => undefined}
				trigger={<button aria-label="Add a picture" type="button" />}
				uploadsOnly={uploadsOnly}
			>
				icon
			</PicturePopover>
		</QueryClientProvider>
	);
}

describe("the picture button", () => {
	test("uploads only: hidden while they are off or not known", () => {
		expect(render(false, true)).toBe("");
		expect(render(undefined, true)).toBe("");
		expect(render(true, true)).toContain('aria-label="Add a picture"');
	});

	test("elsewhere it is always there, for links", () => {
		expect(render(false, false)).toContain('aria-label="Add a picture"');
	});
});

test("a phone offers its photo library and its camera", () => {
	const html = renderToStaticMarkup(
		<PictureSources multiple onFiles={() => undefined} />
	);
	expect(html).toContain("Photo library");
	expect(html).toContain("Take a photo");
	expect(html).toContain('capture="environment"');
	// Not image/*: an iPhone then hands over a JPG of a HEIC photo.
	expect(html).toContain('accept="image/png,image/jpeg,image/webp,image/gif"');
	expect(html.split("multiple")).toHaveLength(2);
});
