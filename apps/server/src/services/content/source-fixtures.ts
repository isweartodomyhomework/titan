// Minimal binary files for the mode-pack tests: just enough of each format
// for the readers in source-formats.ts.
import { deflateSync } from "node:zlib";

const cstr = (text: string) => Buffer.from(`${text}\0`, "latin1");

/** A studio model with these texture names, `$cdmaterials` and includes. */
export function makeMdl(
	textures: readonly string[] = [],
	dirs: readonly string[] = [],
	includes: readonly string[] = []
): Buffer {
	const header = Buffer.alloc(344);
	header.write("IDST", 0, "latin1");
	const textureAt = header.length;
	const dirAt = textureAt + textures.length * 64;
	const includeAt = dirAt + dirs.length * 4;
	const tables = Buffer.alloc(
		textures.length * 64 + dirs.length * 4 + includes.length * 8
	);
	const strings: Buffer[] = [];
	let end = includeAt + includes.length * 8;
	const addString = (text: string) => {
		const at = end;
		const data = cstr(text);
		strings.push(data);
		end += data.length;
		return at;
	};
	for (const [offset, value] of [
		[204, textures.length],
		[208, textureAt],
		[212, dirs.length],
		[216, dirAt],
		[336, includes.length],
		[340, includeAt],
	] as const) {
		header.writeInt32LE(value, offset);
	}
	for (const [i, name] of textures.entries()) {
		const base = textureAt + i * 64;
		tables.writeInt32LE(addString(name) - base, base - header.length);
	}
	for (const [i, dir] of dirs.entries()) {
		tables.writeInt32LE(addString(dir), dirAt + i * 4 - header.length);
	}
	for (const [i, name] of includes.entries()) {
		const base = includeAt + i * 8;
		tables.writeInt32LE(addString(name) - base, base + 4 - header.length);
	}
	return Buffer.concat([header, tables, ...strings]);
}

/** A `_dir.vpk` that lists `[extension, folder, name, preload bytes]`. */
export function makeVpk(
	files: readonly (readonly [string, string, string, number?])[],
	version: 1 | 2 = 2
): Buffer {
	const header = Buffer.alloc(version === 1 ? 12 : 28);
	header.writeUInt32LE(0x55_aa_12_34, 0);
	header.writeUInt32LE(version, 4);
	const body = files.flatMap(([ext, dir, name, preload = 0]) => {
		const entry = Buffer.alloc(18 + preload, 0x61);
		entry.writeUInt16LE(preload, 4);
		const ends = Buffer.alloc(2);
		return [cstr(ext), cstr(dir), cstr(name), entry, ends];
	});
	return Buffer.concat([header, ...body, Buffer.alloc(1)]);
}

/** A compiled plugin whose image holds `strings`. */
export function makeSmx(
	strings: readonly string[],
	compression: 0 | 1 = 1
): Buffer {
	const header = Buffer.alloc(24);
	header.writeUInt32LE(0x53_50_46_46, 0);
	header.writeUInt8(compression, 6);
	header.writeUInt32LE(header.length, 20);
	const image = Buffer.concat(strings.map(cstr));
	return Buffer.concat([header, compression ? deflateSync(image) : image]);
}
