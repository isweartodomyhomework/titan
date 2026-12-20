#!/usr/bin/env bash
# Build Slender Fortress (game/server/plugins/slender, titantf/titan#43) with the pinned SourceMod 1.12
# compiler. Used by game/server/setup-addons.sh on the server and by CI (.github/workflows/game.yml).
#
#   game/scripts/compile-sf2.sh <spcomp64> <out.smx>
#
# Include order: SF2's own includes with the extension includes it was built against (cbasenpc,
# collisionhook, morecolors), then SourceMod's, then the repo's (tf2items, tf2attributes) and the server
# plugins' (nativevotes). Third-party source as released upstream: its compiler warnings are printed, not
# made errors (titan's own plugins build with -E).
set -euo pipefail

G="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SPCOMP=${1:?spcomp64 path}
OUT=${2:?output .smx}
SRC=$G/server/plugins/slender
INC="$(dirname "$SPCOMP")/include"

[[ -x $SPCOMP ]] || { echo "compile-sf2.sh: spcomp not found: $SPCOMP" >&2; exit 2; }
mkdir -p "$(dirname "$OUT")"
OUT="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
# Run from the source dir so `#include "sf2/..."` resolves next to sf2.sp.
(cd "$SRC" && "$SPCOMP" sf2.sp -i"$SRC/include" -i"$INC" -i"$G/tf/addons/sourcemod/scripting/include" \
	-i"$G/server/plugins/include" -O2 -v0 -o"$OUT")
[[ -s $OUT ]] || { echo "compile-sf2.sh: no output" >&2; exit 1; }
echo "compile-sf2.sh: $OUT"
