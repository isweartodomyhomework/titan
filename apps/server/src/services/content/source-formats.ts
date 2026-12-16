// Readers for the binary and material files a mode's assets come in: VPK
// directory listings (the stock game files), models (.mdl), materials
// (.vmt), particles (.pcf) and compiled plugins (.smx). Each returns the
// names of other files it uses. Pure functions, no file access.
import { inflateSync } from "node:zlib";

import {
	materialPath,
	normalizeAssetPath,
	qualifyAssetPath,
} from "./source-assets";

/** Files the engine loads next to a model's `.mdl` (when they exist). */
export const MODEL_COMPANIONS = [
	".vvd",
	".dx80.vtx",
	".dx90.vtx",
	".sw.vtx",
	".vtx",
	".phy",
	".ani",
] as const;

const viewOf = (data: Uint8Array) =>
	new DataView(data.buffer, data.byteOffset, data.byteLength);

function readCString(data: Uint8Array, start: number): [string, number] {
	const end = data.indexOf(0, start);
	if (start < 0 || end === -1) {
		throw new Error("truncated string");
	}
	return [Buffer.from(data.subarray(start, end)).toString("latin1"), end + 1];
}

const VPK_SIGNATURE = 0x55_aa_12_34;
const VPK_ENTRY_BYTES = 18;

/** Every file path in a VPK `_dir.vpk` (version 1 or 2) directory tree. */
export function parseVpkDirectory(data: Uint8Array): string[] {
	const view = viewOf(data);
	if (data.length < 12 || view.getUint32(0, true) !== VPK_SIGNATURE) {
		throw new Error("not a VPK directory file");
	}
	const version = view.getUint32(4, true);
	if (version !== 1 && version !== 2) {
		throw new Error(`unsupported VPK version ${version}`);
	}
	let at = version === 1 ? 12 : 28;
	const next = () => {
		const [text, after] = readCString(data, at);
		at = after;
		return text;
	};
	const paths: string[] = [];
	// Extension, then folder, then file name; an empty string ends each level
	// and a single space stands for "none".
	for (let ext = next(); ext; ext = next()) {
		for (let dir = next(); dir; dir = next()) {
			for (let name = next(); name; name = next()) {
				at += VPK_ENTRY_BYTES + view.getUint16(at + 4, true);
				const folder = dir === " " ? "" : `${dir}/`;
				paths.push(`${folder}${name}${ext === " " ? "" : `.${ext}`}`);
			}
		}
	}
	return paths;
}

const MDL_ID = 0x54_53_44_49; // "IDST"
const MDL_HEADER_BYTES = 344;
const MDL_TEXTURE_BYTES = 64;
const MDL_INCLUDE_BYTES = 8;

export interface MdlReferences {
	/** Animation models this one includes. */
	includes: string[];
	/**
	 * The `.vmt` candidates of each texture: one per `$cdmaterials` folder, in
	 * order. The engine uses the first that exists.
	 */
	textures: string[][];
}

/** What a model needs besides its own files (studiohdr_t, MDL 44-49). */
export function parseMdlReferences(data: Uint8Array): MdlReferences {
	const view = viewOf(data);
	if (data.length < MDL_HEADER_BYTES || view.getUint32(0, true) !== MDL_ID) {
		throw new Error("not a studio model");
	}
	const int = (offset: number) => view.getInt32(offset, true);
	const str = (offset: number) =>
		normalizeAssetPath(readCString(data, offset)[0]);
	const dirs = Array.from({ length: int(212) }, (_, i) =>
		str(int(int(216) + i * 4))
	);
	const textures = Array.from({ length: int(204) }, (_, i) => {
		const base = int(208) + i * MDL_TEXTURE_BYTES;
		const name = str(base + int(base));
		return (dirs.length > 0 ? dirs : [""]).flatMap(
			(dir) => materialPath(`${dir}/${name}.vmt`) ?? []
		);
	});
	const includes = Array.from({ length: int(336) }, (_, i) => {
		const base = int(340) + i * MDL_INCLUDE_BYTES;
		return str(base + int(base + 4));
	});
	return { includes, textures };
}

/** Material parameters whose value is a texture under `materials/`. */
const TEXTURE_KEYS = new Set([
	"$ambientoccltexture",
	"$basetexture",
	"$basetexture2",
	"$blendmodulatetexture",
	"$bumpmap",
	"$bumpmap2",
	"$corneatexture",
	"$detail",
	"$detail1",
	"$detail2",
	"$dudvmap",
	"$emissiveblendbasetexture",
	"$emissiveblendflowtexture",
	"$emissiveblendtexture",
	"$envmap",
	"$envmapmask",
	"$envmapmask2",
	"$flowmap",
	"$hdrbasetexture",
	"$hdrcompressedtexture",
	"$iris",
	"$lightwarptexture",
	"$normalmap",
	"$normalmap2",
	"$phongexponenttexture",
	"$phongwarptexture",
	"$selfillummask",
	"$sheenmap",
	"$sheenmapmask",
	"$texture2",
	"$tintmasktexture",
]);
const VMT_TOKEN_RE = /\/\/[^\r\n]*|"([^"\r\n]*)"?|([{}])|([^\s"{}]+)/gu;
/** `360?$basetexture`, `!srgb?$basetexture`: a condition before the key. */
const KEY_CONDITION_RE = /^[^$?]*\?/u;
const VTF_EXT_RE = /\.vtf$/iu;
const MATERIALS_DIR_RE = /^materials\//iu;
/** Textures the engine makes itself: cubemaps and render targets. */
const ENGINE_TEXTURE_RE = /^(?:_rt_|env_cubemap$)/iu;

function vmtReference(rawKey: string, rawValue: string): string | null {
	const key = rawKey.toLowerCase().replace(KEY_CONDITION_RE, "");
	const value = normalizeAssetPath(rawValue);
	if (key === "include") {
		return qualifyAssetPath(value);
	}
	if (!(value && TEXTURE_KEYS.has(key)) || ENGINE_TEXTURE_RE.test(value)) {
		return null;
	}
	const name = value.replace(VTF_EXT_RE, "").replace(MATERIALS_DIR_RE, "");
	return materialPath(`${name}.vtf`);
}

/**
 * Files a material needs: the `.vtf` textures its parameters name and, for
 * patch materials, the `.vmt` it includes.
 */
export function parseVmtReferences(text: string): string[] {
	const refs = new Set<string>();
	let key: string | null = null;
	for (const [token, quoted, brace, bare] of text.matchAll(VMT_TOKEN_RE)) {
		if (brace) {
			key = null;
		} else if (!token.startsWith("//")) {
			const value = quoted ?? bare ?? "";
			if (key === null) {
				key = value;
				continue;
			}
			const ref = vmtReference(key, value);
			if (ref) {
				refs.add(ref);
			}
			key = null;
		}
	}
	return [...refs].sort();
}

const NON_TEXT_RE = /\p{Cc}+/u;
const VMT_EXT_RE = /\.vmt$/iu;

const binaryStrings = (data: Uint8Array) =>
	Buffer.from(data).toString("latin1").split(NON_TEXT_RE);

/** Materials a particle file's systems draw with. */
export function parsePcfReferences(data: Uint8Array): string[] {
	const refs = new Set<string>();
	for (const value of binaryStrings(data)) {
		const path = VMT_EXT_RE.test(value) ? qualifyAssetPath(value) : null;
		if (path) {
			refs.add(path);
		}
	}
	return [...refs].sort();
}

const SMX_MAGIC = 0x53_50_46_46;
const SMX_HEADER_BYTES = 24;

/**
 * Every string in a compiled plugin. The layout is described in
 * `scripts/game/smx.ts`; here the sections don't matter, only the inflated
 * image that follows the header.
 */
export function readSmxStrings(data: Uint8Array): string[] {
	const view = viewOf(data);
	if (data.length < SMX_HEADER_BYTES || view.getUint32(0, true) !== SMX_MAGIC) {
		throw new Error("not an SMX file");
	}
	const compression = view.getUint8(6);
	if (compression > 1) {
		throw new Error(`unknown SMX compression ${compression}`);
	}
	const body = data.subarray(view.getUint32(20, true));
	return binaryStrings(compression === 1 ? inflateSync(body) : body).filter(
		Boolean
	);
}
