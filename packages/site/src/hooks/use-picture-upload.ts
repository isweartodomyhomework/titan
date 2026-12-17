"use client";

import type { MediaUpload } from "@hype/contracts/media-uploads";
import { useMutation, useQuery } from "@tanstack/react-query";

import {
	mediaUploadStatusQuery,
	uploadErrorText,
	uploadPicture,
} from "@/lib/media-upload";

/**
 * Sending a picture from a form field or a toolbar. `enabled` is false until
 * the server says it takes uploads, and stays false where no media storage is
 * set up: the control then offers its link box only.
 */
export function usePictureUpload(onUploaded: (upload: MediaUpload) => void) {
	const status = useQuery(mediaUploadStatusQuery);
	const upload = useMutation({
		mutationFn: (file: File) => uploadPicture(file),
		onSuccess: onUploaded,
	});
	return {
		enabled: status.data?.enabled === true,
		/** Why the last try failed, or null. */
		error: upload.error ? uploadErrorText(upload.error) : null,
		pending: upload.isPending,
		reset: upload.reset,
		send: (file: File | undefined) => {
			if (file && !upload.isPending) {
				upload.mutate(file);
			}
		},
	};
}
