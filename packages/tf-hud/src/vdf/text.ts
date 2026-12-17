// Game text files come as UTF-8 (with or without a byte order mark) or as
// UTF-16 LE with a mark, like the localisation files.

const UTF16_LE_MARK = [0xff, 0xfe] as const;
const UTF8_MARK = [0xef, 0xbb, 0xbf] as const;

function startsWith(bytes: Uint8Array, mark: readonly number[]): boolean {
	return mark.every((value, index) => bytes[index] === value);
}

/**
 * Edited text as the bytes of its file: the byte order mark and encoding stay
 * those of the original.
 */
export function encodeLike(original: Uint8Array, text: string): Uint8Array {
	if (startsWith(original, UTF16_LE_MARK)) {
		const out = new Uint8Array(2 + text.length * 2);
		out.set(UTF16_LE_MARK);
		const view = new DataView(out.buffer);
		for (let index = 0; index < text.length; index += 1) {
			view.setUint16(2 + index * 2, text.charCodeAt(index), true);
		}
		return out;
	}
	const bytes = new TextEncoder().encode(text);
	return startsWith(original, UTF8_MARK)
		? new Uint8Array([...UTF8_MARK, ...bytes])
		: bytes;
}

export function decodeText(bytes: Uint8Array): string {
	if (startsWith(bytes, UTF16_LE_MARK)) {
		return new TextDecoder("utf-16le").decode(bytes.subarray(2));
	}
	if (startsWith(bytes, UTF8_MARK)) {
		return new TextDecoder().decode(bytes.subarray(UTF8_MARK.length));
	}
	return new TextDecoder().decode(bytes);
}
