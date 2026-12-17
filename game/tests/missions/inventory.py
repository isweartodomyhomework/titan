#!/usr/bin/env python3
"""inventory.py <rotation.txt> <allmaps.txt> <pops.txt> <tf2_misc_dir.vpk>: every mission of the rotation's MvM maps as JSON.

allmaps.txt lists the maps on the server's disk, pops.txt its mission files, one per line. As in titan-mvm's
mission.sp, a mission belongs to the map with the longest name that it starts with. Valve's own missions come from
the list inside the game's VPK. Missions of game/custom/mvm/missions-pulled.txt are left out, as titan-mvm leaves them out.
"""
import json
import os
import re
import sys

PULLED = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "custom", "mvm", "missions-pulled.txt")


def main():
    with open(sys.argv[1], encoding="utf-8") as f:
        rotation = {x.split("//")[0].strip().lower() for x in f}
    rotation = {m for m in rotation if m.startswith("mvm_")}
    with open(sys.argv[2], encoding="utf-8") as f:
        maps = rotation | {x.strip().lower() for x in f if x.strip()}
    with open(sys.argv[3], encoding="utf-8", errors="replace") as f:
        names = {x.strip().rsplit("/", 1)[-1] for x in f}
    with open(sys.argv[4], "rb") as f:
        tree = f.read()
    at = tree.index(b"\0scripts/population\0")  # then "name, 0, 18 bytes of entry" for each file, until an empty name
    at += 20
    while tree[at] != 0:
        end = tree.index(b"\0", at)
        names.add(tree[at:end].decode() + ".pop")
        at = end + 1 + 18 + int.from_bytes(tree[end + 5 : end + 7], "little")
    with open(PULLED, encoding="utf-8") as f:
        pulled = {x.split("//")[0].strip().lower() for x in f} - {""}
    out = {}
    for n in sorted(names):  # two names that differ in letter case only are one mission
        low = n.lower()[:-4]
        if not n.lower().endswith(".pop") or not low.startswith("mvm_") or low in pulled:
            continue
        hit = max((m for m in maps if low == m or low.startswith(m + "_")), key=len, default="")
        if hit in rotation:
            out.setdefault(low, {"map": hit, "mission": n[:-4]})
    missing = rotation - {x["map"] for x in out.values()}
    if missing:
        sys.exit(f"maps without a mission: {sorted(missing)}")
    json.dump(sorted(out.values(), key=lambda x: (x["map"], x["mission"].lower())), sys.stdout, indent=0)


if __name__ == "__main__":
    main()
