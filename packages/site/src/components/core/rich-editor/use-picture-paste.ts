"use client";

import type { MediaUploadStatus } from "@hype/contracts/media-uploads";
import { useQueryClient } from "@tanstack/react-query";
import { KEYS, type TRange } from "platejs";
import type { PlateEditor } from "platejs/react";
import { type ClipboardEvent, type DragEvent, useCallback } from "react";

import {
	mediaUploadStatusQuery,
	picturesOf,
	uploadErrorText,
	uploadPicture,
} from "@/lib/media-upload";
import { toast } from "@/lib/toast";

/** Pictures of one paste or drop; more is most likely a slip. */
const MAX_AT_ONCE = 10;

/**
 * Puts pictures on lines of their own below the line `at` is in, or in its
 * place when that line is empty. The caret moves on only when it is still
 * where the pictures were asked for: the writer may have gone on typing.
 */
export function insertPictures(
	editor: PlateEditor,
	urls: readonly string[],
	at: TRange | null
): void {
	// The text was replaced while the pictures were on their way (the post was
	// sent, the form was cleared): they go at the end of what is there now.
	const line = Math.min(
		at?.focus.path[0] ?? editor.children.length - 1,
		editor.children.length - 1
	);
	const here = editor.selection?.focus.path[0] === line;
	const takesLine = line >= 0 && editor.api.isEmpty([line]);
	const first = takesLine ? line : line + 1;
	const after = first + urls.length;
	editor.tf.withoutNormalizing(() => {
		if (takesLine) {
			editor.tf.removeNodes({ at: [line] });
		}
		editor.tf.insertNodes(
			urls.map((url) => ({ children: [{ text: "" }], type: KEYS.img, url })),
			{ at: [first] }
		);
		if (!editor.children[after]) {
			editor.tf.insertNodes(
				{ children: [{ text: "" }], type: KEYS.p },
				{ at: [after] }
			);
		}
	});
	if (here) {
		editor.tf.select(editor.api.start([after]));
	}
}

/**
 * Pasting or dropping a picture into the editor uploads it and puts it in the
 * text, or hands it to `onPictures`. Where uploads are not set up the editor
 * does what it did before.
 */
export function usePicturePaste(
	editor: PlateEditor,
	onPictures?: (files: File[]) => void
) {
	const queryClient = useQueryClient();

	/** Ask early whether uploads are on: a paste has to be taken at once. */
	const warm = useCallback(() => {
		queryClient.prefetchQuery(mediaUploadStatusQuery);
	}, [queryClient]);

	const take = (
		event: ClipboardEvent | DragEvent,
		data: DataTransfer,
		at: TRange | null
	): boolean => {
		const status = queryClient.getQueryData<MediaUploadStatus>(
			mediaUploadStatusQuery.queryKey
		);
		const files = status?.enabled ? picturesOf(data) : [];
		if (files.length === 0) {
			return false;
		}
		event.preventDefault();
		if (onPictures) {
			onPictures(files);
		} else {
			send(editor, files.slice(0, MAX_AT_ONCE), at);
		}
		return true;
	};

	return {
		onDragOver: warm,
		onDrop: (event: DragEvent) =>
			take(
				event,
				event.dataTransfer,
				editor.api.findEventRange(event) ?? editor.selection
			),
		onFocus: warm,
		onPaste: (event: ClipboardEvent) =>
			take(event, event.clipboardData, editor.selection),
	};
}

async function send(
	editor: PlateEditor,
	files: readonly File[],
	at: TRange | null
): Promise<void> {
	// Follows the place while the text around it changes.
	const place = at ? editor.api.rangeRef(at) : null;
	const id = toast.loading(
		files.length === 1
			? "Uploading the picture"
			: `Uploading ${files.length} pictures`
	);
	const urls: string[] = [];
	let failure: string | null = null;
	for (const file of files) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one at a time, in the order given
			urls.push((await uploadPicture(file)).url);
		} catch (error) {
			failure = uploadErrorText(error);
			break;
		}
	}
	const range = place?.unref() ?? null;
	if (urls.length > 0) {
		insertPictures(editor, urls, range);
	}
	if (failure) {
		toast.error(failure, { id });
	} else {
		toast.dismiss(id);
	}
}
