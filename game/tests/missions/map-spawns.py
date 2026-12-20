#!/usr/bin/env python3
"""Spawn names of the MvM maps, for the popfile spawn check (titantf/titan#959).

A popfile's Where names an info_player_teamspawn by its targetname. A mission
whose Where names a spawn its map lacks floods the console with "Invalid Where
argument" and its robots never leave that spawn. This reads each map's entity
lump and writes, one map per line, the targetnames of its
info_player_teamspawn entities, in lower case (TF2 matches them without case).
scripts/game/mvm-spawns.test.ts checks every popfile of game/custom/mvm against
the file.

Run it on a game server after a map is added or replaced:

    sudo sh -c 'python3 map-spawns.py /srv/tf2/server/tf/maps/mvm_*.bsp' > map-spawns.json
"""
import json
import lzma
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "ma-talk"))
import bspio  # noqa: E402


def spawn_names(path):
    with open(path, "rb") as f:
        data = f.read()
    names = set()
    for ent in bspio.entities(data):
        keys = {k.lower(): v for k, v in ent}
        if keys.get("classname", "").lower() == "info_player_teamspawn":
            name = keys.get("targetname", "").strip().lower()
            if name:
                names.add(name)
    return sorted(names)


def main(paths):
    rows = []
    for path in sorted(paths, key=lambda p: os.path.basename(p).lower()):
        name = os.path.basename(path)[:-4].lower()
        try:
            rows.append(f"\t{json.dumps(name)}: {json.dumps(spawn_names(path))}")
        except (OSError, ValueError, AssertionError, lzma.LZMAError) as e:
            print(f"{name}: {e}", file=sys.stderr)
    sys.stdout.write("{\n" + ",\n".join(rows) + "\n}\n")


if __name__ == "__main__":
    main(sys.argv[1:])
