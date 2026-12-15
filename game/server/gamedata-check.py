#!/usr/bin/env python3
"""titan gamedata check: compares SourceMod gamedata with a TF2 server binary.

A wrong vtable offset makes a plugin call another function, and the server crashes (a plugin with
infinite ammo crashed the MvM server that way). Every TF2 update can move the offsets.

  gamedata-check.py SERVER_SRV_SO PATH... [--like DIR] [--quiet]

  PATH         gamedata files, or folders with *.txt
  --like DIR   of a folder PATH, only the files whose name is also in DIR (this repo's gamedata)
  --quiet      print only problems

Prints "WRONG file: key is OLD, must be NEW" for an offset and "STALE file: key ..." for a signature that
the binary does not have. Exit 0: no wrong offset, 1: a wrong offset, 2: the check could not run.
A stale signature alone does not fail the check: SourceMod refuses to load it, so nothing crashes.

How: the sections SourceMod reads for TF2 ("tf", and "#default" when it supports TF2), the "linux" or
"linux64" value that fits the binary. A key "Class::Method" is looked up in the first vtable of that
class, the one SDKCall and DHooks use on an entity; ALIAS names the function of other keys. Offsets of
struct members and code patches (SKIP) are not in a vtable: they are counted, not checked.
Tested by scripts/game/gamedata-check.test.ts. Stdlib only.
"""
import argparse
import os
import re
import struct
import sys

GAMES = {"tf", "team fortress"}
ENGINES = {"tf2", "orangebox_valve"}
SKIP = re.compile(
    r"(?:^|::)m_|^sizeof\(|^(?:Patch|Payload|Offset)_"
    # cbasenpc, ff2: places in code or in an object
    r"|^(?:TheNavMesh|TheNavAreas|g_TouchTrace|GetCurrentCommand)$"
)
# Keys that do not name their function -> the function
ALIAS = {
    "AcceptInput": "CBaseEntity::AcceptInput",
    "CBaseObject::GetBaseHealth": "CObjectSentrygun::GetBaseHealth",  # no slot in CBaseObject itself
    "EquipWearable": "CTFPlayer::EquipWearable",
    "GiveNamedItem": "CTFPlayer::GiveNamedItem",
    "ISchemaAttributeTypeBase::BConvertStringToEconAttributeValue": "CSchemaAttributeType_String::BConvertStringToEconAttributeValue",
    "ISchemaAttributeTypeBase::BSupportsGame...": "CSchemaAttributeType_String::BSupportsGameplayModificationAndNetworking",
    "ISchemaAttributeTypeBase::InitializeNewEconAttributeValue": "CSchemaAttributeType_String::InitializeNewEconAttributeValue",
    "ISchemaAttributeTypeBase::UnloadEconAttributeValue": "CSchemaAttributeType_String::UnloadEconAttributeValue",
    "SetWinningTeam": "CTFGameRules::SetWinningTeam",
    "UpdateOnRemove": "CBaseEntity::UpdateOnRemove",
    "WeaponEquip": "CTFPlayer::Weapon_Equip",
}
# Functions with overloads -> the (mangled) arguments of the one the plugins call
ARGUMENTS = {
    "CBaseObject::CanBeUpgraded": "P9CTFPlayer",
    "CTFPlayer::GiveNamedItem": "PKciPK13CEconItemViewb",
    "CTFPlayer::RemoveAmmo": "ii",
    "CTFProjectile_SpellFireball::Explode": "PK10CGameTrace",
}
# Byte patterns known to be gone from the binary: the plugin runs without that patch (issue 613).
KNOWN_STALE = {
    "tank.txt": {
        "Patch_FlagDropBonk", "Patch_FlagTauntBonk", "Patch_FlagTouchBonk", "Patch_FlagTouchUber",
        "Patch_Knockback", "Patch_PhysicsSimulate",
    },
    "thriller.plugin.txt": {"ThrillerTaunt"},
}
TOKEN = re.compile(r'//[^\n]*|/\*.*?\*/|"((?:\\.|[^"\\])*)"|([{}])|([^\s{}"]+)', re.S)


class Elf:
    """The symbols and vtables of an x86 ELF library (the TF2 server keeps its symbol table)."""

    def __init__(self, path):
        with open(path, "rb") as f:
            self.data = f.read()
        d = self.data
        if d[:4] != b"\x7fELF" or d[4] not in (1, 2):
            raise ValueError(f"{path} is not an ELF file")
        self.wide = d[4] == 2
        self.size = 8 if self.wide else 4
        self.word_format = "<Q" if self.wide else "<I"
        table, = struct.unpack_from(self.word_format, d, 40 if self.wide else 32)
        entry, count = struct.unpack_from("<HH", d, 58 if self.wide else 46)
        layout = "<IIQQQQIIQQ" if self.wide else "<10I"
        self.sections = [struct.unpack_from(layout, d, table + i * entry) for i in range(count)]
        self.symbols, self.names, names_of = {}, {}, {}
        for i, s in enumerate(self.sections):
            if s[1] in (2, 11):  # SHT_SYMTAB, SHT_DYNSYM
                names_of[i] = self._symbols(s)
        self.relocations = {}
        for s in self.sections:
            if s[1] in (4, 9):  # SHT_RELA, SHT_REL
                self._relocations(s, names_of.get(s[6], []))
        if not self.symbols:
            raise ValueError(f"{path} has no symbols")

    def _symbols(self, section):
        d, out = self.data, []
        strings = self.sections[section[6]][4]
        for o in range(section[4], section[4] + section[5], section[9]):
            if self.wide:
                name, info, _, _, value, size = struct.unpack_from("<IBBHQQ", d, o)
            else:
                name, value, size, info, _, _ = struct.unpack_from("<IIIBBH", d, o)
            start = strings + name
            text = d[start:d.index(b"\0", start)].decode("latin1")
            out.append(text)
            if value and text:
                self.symbols.setdefault(text, (value, size))
                self.names.setdefault(value, set()).add(text)
        return out

    def _relocations(self, section, names):
        layout = struct.Struct(("<QQq" if self.wide else "<IIi") if section[1] == 4 else ("<QQ" if self.wide else "<II"))
        for o in range(section[4], section[4] + section[5], layout.size):
            row = layout.unpack_from(self.data, o)
            symbol = row[1] >> (32 if self.wide else 8)
            name = names[symbol] if 0 < symbol < len(names) else None
            if name or len(row) > 2:  # without a name and an addend, the word itself holds the address
                self.relocations[row[0]] = (name, row[2] if len(row) > 2 else 0)

    def entry(self, address):
        """The names of what the pointer at this address points to."""
        name, value = self.relocations.get(address, (None, None))
        if name:
            return {name}
        if value is None:
            for s in self.sections:
                if s[3] and s[1] != 8 and s[3] <= address < s[3] + s[5]:
                    value, = struct.unpack_from(self.word_format, self.data, address - s[3] + s[4])
                    break
        return self.names.get(value, set())

    def vtable(self, cls):
        """The functions of the class's first vtable, or None. Later ones belong to its other bases."""
        address, size = self.symbols.get("_ZTV" + cls, (0, 0))
        rows = [self.entry(address + i) for i in range(0, size, self.size)]
        if not rows:
            return None
        info = [i for i, names in enumerate(rows) if any(n.startswith("_ZTI") for n in names)]
        # a vtable is: offset to top, typeinfo, functions
        return rows[2:info[1] - 1] if len(info) > 1 else rows[2:]


def parse(text):
    """Valve KeyValues as [(key, value or list)], in file order."""
    root, stack, key = [], [], None
    level = root
    for m in TOKEN.finditer(text):
        if m.group(2) == "{":
            child = []
            level.append((key or "", child))
            stack.append(level)
            level, key = child, None
        elif m.group(2) == "}":
            level, key = (stack.pop() if stack else root), None
        elif m.group(1) is not None or m.group(3) is not None:
            word = m.group(1) if m.group(1) is not None else m.group(3)
            if key is None:
                key = word
            else:
                level.append((key, word))
                key = None
    return root


def children(level, name):
    return [v for k, v in level if k.lower() == name.lower() and isinstance(v, list)]


def supports_tf2(game):
    rules = [r for s in children(game, "#supported") for r in s]
    return not rules or any(
        isinstance(v, str) and v.lower() in {"game": GAMES, "engine": ENGINES}.get(k.lower(), ()) for k, v in rules
    )


def read_gamedata(path, platform):
    """({offset key: number}, {signature key: (library, text)}) as SourceMod reads them for TF2."""
    with open(path, encoding="utf-8", errors="replace") as f:
        root = parse(f.read())
    offsets, signatures = {}, {}
    for name, game in (g for top in children(root, "Games") for g in top):
        if not isinstance(game, list) or name.lower() not in GAMES | {"#default", "*"}:
            continue
        if not supports_tf2(game):
            continue
        for key, value in (o for s in children(game, "Offsets") for o in s):
            number = value if isinstance(value, str) else dict(value).get(platform)
            if isinstance(number, str):
                offsets[key] = int(number, 0)
        for key, value in (o for s in children(game, "Signatures") for o in s):
            if isinstance(value, list) and isinstance(dict(value).get(platform), str):
                signatures[key] = (dict(value).get("library", "server"), dict(value)[platform])
    return offsets, signatures


def method(symbol):
    """_ZN9CTFPlayer12ForceRespawnEv -> ("ForceRespawn", "v")"""
    start = re.match(r"_ZN[KV]*(?=\d)", symbol)
    at, depth, last = start.end() if start else len(symbol), 0, ""
    while at < len(symbol):
        number = re.match(r"\d+", symbol[at:])
        if number:
            at += number.end()
            name, at = symbol[at:at + int(number.group())], at + int(number.group())
            last = last if depth else name
        elif symbol[at] == "I":  # template arguments up to their E
            depth, at = depth + 1, at + 1
        elif symbol[at] == "E" and depth == 0:
            return last, symbol[at + 1:]
        elif depth:
            depth, at = depth - (symbol[at] == "E"), at + 1
        else:
            break
    return "", ""


def right_offsets(elf, key):
    """The slots this key can mean in this binary; empty when the class or the function is not there."""
    function = ALIAS.get(key, key.partition("(")[0])
    cls, _, name = function.rpartition("::")
    table = elf.vtable(f"{len(cls)}{cls}")
    if table is None:
        return []
    if name == "vtable_entries":
        return [len(table)]
    want = ARGUMENTS.get(function)
    return [
        i for i, symbols in enumerate(table)
        if any(n == name and want in (None, a) for n, a in map(method, symbols))
    ]


def has_signature(elf, text):
    if text.startswith("@"):
        return text[1:] in elf.symbols
    bytes_ = re.findall(r"\\x([0-9A-Fa-f]{2})|(.)", text, re.S)
    pattern = b"".join(
        b"." if h.upper() == "2A" else re.escape(bytes([int(h, 16)]) if h else c.encode("latin1", "replace"))
        for h, c in bytes_
    )
    return re.search(pattern, elf.data, re.S) is not None


def gamedata_files(paths, like):
    for path in paths:
        if not os.path.isdir(path):
            yield path
            continue
        for name in sorted(os.listdir(path)):
            if name.endswith(".txt") and (not like or os.path.isfile(os.path.join(like, name))):
                yield os.path.join(path, name)


def main():
    cli = argparse.ArgumentParser(description="Compare SourceMod gamedata with a TF2 server binary.")
    cli.add_argument("binary")
    cli.add_argument("paths", nargs="+")
    cli.add_argument("--like")
    cli.add_argument("--quiet", action="store_true")
    args = cli.parse_args()
    files = list(gamedata_files(args.paths, args.like))
    if not files:
        raise ValueError("no gamedata files")
    elf = Elf(args.binary)
    engine = os.path.join(os.path.dirname(os.path.abspath(args.binary)), "engine_srv.so")
    libraries = {"server": elf, "engine": Elf(engine) if os.path.isfile(engine) else None}
    right = wrong = skipped = stale = 0
    for path in files:
        file = os.path.basename(path)
        offsets, signatures = read_gamedata(path, "linux64" if elf.wide else "linux")
        for key, value in offsets.items():
            if SKIP.search(key):
                skipped += 1
                continue
            slots = right_offsets(elf, key)
            if value in slots:
                right += 1
                continue
            wrong += 1
            must = "must be " + " or ".join(map(str, slots)) if slots else "but the binary has no such virtual function"
            print(f"WRONG {file}: {key} is {value}, {must}")
        for key, (library, text) in signatures.items():
            binary = libraries.get(library)
            if binary is None or key in KNOWN_STALE.get(file, ()) or has_signature(binary, text):
                continue
            stale += 1
            print(f"STALE {file}: signature {key} is not in {library}_srv.so")
    if not args.quiet:
        print(f"{len(files)} files: {right} offsets right, {wrong} wrong, {skipped} not in a vtable (not checked), "
              f"{stale} stale signatures")
    return 1 if wrong else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, struct.error, IndexError) as e:
        print(f"gamedata-check: {e}", file=sys.stderr)
        sys.exit(2)
