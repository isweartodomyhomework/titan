/// <reference types="bun" />
import { describe, expect, test } from "bun:test";
import type { MediaUpload } from "@hype/contracts/media-uploads";
import { renderToStaticMarkup } from "react-dom/server";

import { PendingMessage } from "@/components/social/comment-item";
import { PictureStrip, uploadLabel } from "@/components/social/picture-strip";
import type { PictureAttachments } from "@/hooks/use-picture-attachments";
import type { AttachedPicture } from "@/lib/picture-attachments";

const URL_A = "https://media.example.com/uploads/a.webp";

const picture = (part: Partial<AttachedPicture>): AttachedPicture => ({
	error: null,
	file: new File(["x"], "a.png", { type: "image/png" }),
	id: part.state ?? "waiting",
	preview: "blob:a",
	progress: 0,
	state: "waiting",
	upload: null,
	used: false,
	...part,
});

const render = (items: AttachedPicture[], locked = false) =>
	renderToStaticMarkup(
		<PictureStrip
			locked={locked}
			pictures={{ items } as unknown as PictureAttachments}
		/>
	);

describe("the previews of a draft", () => {
	test("nothing picked, nothing shown", () => {
		expect(render([])).toBe("");
	});

	test("one on its way has its progress and can be taken out", () => {
		const html = render([picture({ progress: 0.42, state: "uploading" })]);
		expect(html).toContain('src="blob:a"');
		expect(html).toContain('role="progressbar"');
		expect(html).toContain('aria-valuenow="42"');
		expect(html).toContain('aria-label="Remove picture 1"');
	});

	test("a stored one has no bar", () => {
		const html = render([
			picture({
				progress: 1,
				state: "done",
				upload: { id: "a", url: URL_A } as MediaUpload,
			}),
		]);
		expect(html).not.toContain("progressbar");
		expect(html).not.toContain("again");
	});

	test("a failed one says why, once, and offers another try", () => {
		const error = "There is no room for more pictures right now.";
		const html = render([
			picture({ error, id: "1", state: "failed" }),
			picture({ error, id: "2", state: "failed" }),
		]);
		expect(html).toContain('role="alert"');
		expect(html.split(error)).toHaveLength(2);
		expect(html).toContain('aria-label="Try picture 2 again"');
	});

	test("nothing can be taken out while the post is sent", () => {
		expect(render([picture({ state: "done" })], true)).not.toContain("Remove");
	});

	test("what the bar says", () => {
		expect(uploadLabel(picture({}))).toBe("Waiting to upload");
		expect(uploadLabel(picture({ progress: 0.5, state: "uploading" }))).toBe(
			"Uploading, 50%"
		);
		expect(uploadLabel(picture({ progress: 1, state: "uploading" }))).toBe(
			"Saving the picture"
		);
	});
});

describe("a comment on its way", () => {
	test("shows its pictures, not their addresses", () => {
		const html = renderToStaticMarkup(
			<PendingMessage message={`look\n\n![](${URL_A})`} />
		);
		expect(html).toContain(">look</p>");
		expect(html).toContain(`src="${URL_A}"`);
		expect(html).not.toContain("![]");
	});

	test("a picture alone has no empty line", () => {
		const html = renderToStaticMarkup(
			<PendingMessage message={`![](${URL_A})`} />
		);
		expect(html).not.toContain("<p");
	});
});
