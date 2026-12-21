#!/usr/bin/env python3
"""Golden skin class models (titantf/titan#1346).

Makes the nine "models/titan/golden/<class>.mdl" from the stock class models in a TF2 install's
tf2_misc VPK: the stock .vvd, .dx90.vtx and .phy unchanged, and an .mdl whose every material is
"models/titan/golden/gold", a patch of the stock Saxxy statue material
(materials/models/player/shared/gold_player.vmt, the one the gold ragdoll draws). No new textures
and no recompile: the .mdl gets two strings appended and its texture and $cdmaterials offsets
pointed at them, so bones, animations, hitboxes and the VVD/VTX checksum stay the stock ones.

  python3 golden-models.py archives <tf/tf2_misc_dir.vpk>   VPK archive numbers holding the models
  python3 golden-models.py build <tf/tf2_misc_dir.vpk> <out>  writes <out>/models and <out>/materials
  python3 golden-models.py list <out>                         "<git blob sha1>\t<bytes>\t<path>" lines

Run by .github/workflows/golden-models.yml, which uploads <out> to the FastDL; the game servers fetch
the same files (game/server/golden-files.txt, setup-golden.sh) and titan-cosmetics (skin_apply.sp)
puts them in the downloads table. The files are made from Valve's and never go into git.
"""

import hashlib
import os
import struct
import sys

CLASSES = ("scout", "soldier", "pyro", "demo", "medic", "heavy", "sniper", "spy", "engineer")
PARTS = (".mdl", ".vvd", ".dx90.vtx", ".phy")
OUT_DIR = "models/titan/golden"
CD_MATERIALS = b"models\\titan\\golden\\\0"
TEXTURE = b"gold\0"
VMT = '"patch"\n{\n\t"include"\t"materials/models/player/shared/gold_player.vmt"\n}\n'


def vpk_tree(path):
    """{path: (archive, offset, length, preload, data start)} of a VPK directory file (v1 or v2)."""
    with open(path, "rb") as f:
        sig, ver, size = struct.unpack("<III", f.read(12))
        if sig != 0x55AA1234:
            sys.exit(f"{path}: not a VPK directory")
        head = 12 if ver == 1 else 28
        f.seek(head)
        data = f.read(size)
    pos, out = 0, {}

    def cstr():
        nonlocal pos
        end = data.index(b"\0", pos)
        s = data[pos:end].decode("latin-1")
        pos = end + 1
        return s

    while ext := cstr():
        while folder := cstr():
            while name := cstr():
                _crc, pre, idx, off, length, _end = struct.unpack_from("<IHHIIH", data, pos)
                pos += 18
                full = (folder + "/" if folder != " " else "") + name + ("." + ext if ext != " " else "")
                out[full.lower()] = (idx, off, length, data[pos : pos + pre], head + size)
                pos += pre
    return out


def vpk_read(dir_path, entry):
    idx, off, length, pre, start = entry
    if length == 0:
        return pre
    path, at = (dir_path, start + off) if idx == 0x7FFF else (dir_path.replace("_dir.vpk", f"_{idx:03d}.vpk"), off)
    with open(path, "rb") as f:
        f.seek(at)
        return pre + f.read(length)


def stock_paths():
    return [f"models/player/{c}{p}" for c in CLASSES for p in PARTS]


def gold_mdl(mdl, cls):
    """The stock class .mdl with every texture name "gold" and every $cdmaterials our folder."""
    b = bytearray(mdl)
    ident, version = struct.unpack_from("<4si", b, 0)
    if ident != b"IDST" or not 44 <= version <= 49:
        sys.exit(f"{cls}.mdl: not a studio model ({ident!r} v{version})")
    if struct.unpack_from("<i", b, 76)[0] != len(b):
        sys.exit(f"{cls}.mdl: header length does not match the file")
    num_tex, tex_index, num_cd, cd_index = struct.unpack_from("<4i", b, 204)
    name = f"titan/golden/{cls}.mdl".encode()
    b[12:76] = name.ljust(64, b"\0")
    while len(b) % 4:
        b.append(0)
    cd_at = len(b)
    b += CD_MATERIALS
    tex_at = len(b)
    b += TEXTURE
    while len(b) % 4:
        b.append(0)
    for i in range(num_cd):
        struct.pack_into("<i", b, cd_index + 4 * i, cd_at)
    for i in range(num_tex):
        at = tex_index + 64 * i
        struct.pack_into("<i", b, at, tex_at - at)
    struct.pack_into("<i", b, 76, len(b))
    return bytes(b), num_tex, num_cd


def build(vpk, out):
    tree = vpk_tree(vpk)
    for path in stock_paths():
        if path not in tree:
            sys.exit(f"{path} is not in {vpk}")
        data = vpk_read(vpk, tree[path])
        cls, part = path[len("models/player/") :].split(".", 1)
        if part == "mdl":
            data, nt, ncd = gold_mdl(data, cls)
            print(f"{cls}.mdl: {nt} textures, {ncd} $cdmaterials -> gold")
        dst = os.path.join(out, OUT_DIR, f"{cls}.{part}")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        with open(dst, "wb") as f:
            f.write(data)
    vmt = os.path.join(out, "materials", OUT_DIR, "gold.vmt")
    os.makedirs(os.path.dirname(vmt), exist_ok=True)
    with open(vmt, "w", newline="\n") as f:
        f.write(VMT)


def listing(out):
    rows = []
    for root, _dirs, files in os.walk(out):
        for n in files:
            full = os.path.join(root, n)
            data = open(full, "rb").read()
            sha = hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()
            rows.append(f"{sha}\t{len(data)}\t{os.path.relpath(full, out).replace(os.sep, '/')}")
    print("\n".join(sorted(rows, key=lambda r: r.split("\t")[2])))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    if cmd == "archives" and len(sys.argv) == 3:
        t = vpk_tree(sys.argv[2])
        print(" ".join(sorted({f"{t[p][0]:03d}" for p in stock_paths() if p in t and t[p][0] != 0x7FFF})))
    elif cmd == "build" and len(sys.argv) == 4:
        build(sys.argv[2], sys.argv[3])
    elif cmd == "list" and len(sys.argv) == 3:
        listing(sys.argv[2])
    else:
        sys.exit(__doc__)
