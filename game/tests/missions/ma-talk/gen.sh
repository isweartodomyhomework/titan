#!/usr/bin/env bash
# Machine Attacks talk timing (titantf/titan#715): fetch each map of the MvM rotation from FastDL, dump its
# entities, and write the titan-matalk edits and a report per map. Runs on GitHub Actions (.github/workflows/ma-talk.yml).
#
#   gen.sh <work dir> [map ...]        (no maps: every mvm_ma_ map of game/server/rotations/mvm.txt)
#
# Writes <work dir>/out/<map>.cfg (copy the ones whose bot run passed to game/custom/mvm/ma-talk/),
# <work dir>/out/<map>.json and <work dir>/table.md; the second pass (pace.py: shorter text and waits, replacing
# the first) writes <work dir>/pace/<map>.cfg and .json. Dumps are kept in <work dir>/dumps, so a rerun is fast.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
G="$(cd "$HERE/../../.." && pwd)"
W="${1:?work dir}"; shift
ROT="$G/server/rotations/mvm.txt"
mkdir -p "$W/dumps" "$W/out"
maps=("$@")
((${#maps[@]})) || mapfile -t maps < <(grep -o '^mvm_ma_[a-z0-9_]*' "$ROT")
for m in "${maps[@]}"; do
	if [[ ! -s $W/dumps/$m.json ]]; then
		# FastDL turns away clients that do not say they are the game (setup-potato-memes.sh does the same).
		curl -sSfL --retry 3 -A "Half-Life 2" "https://zeus.titan.tf/tf/maps/$m.bsp.bz2" -o "$W/$m.bsp.bz2" ||
			{ echo "fetch failed: $m" >&2; exit 1; }
		nice -n 10 bunzip2 -f "$W/$m.bsp.bz2"
		nice -n 10 python3 "$HERE/bspio.py" "$W/$m.bsp" > "$W/dumps/$m.json.tmp"
		mv "$W/dumps/$m.json.tmp" "$W/dumps/$m.json"
		rm -f "$W/$m.bsp"
	fi
	# The map's mission: <map>.pop, else its default difficulty (<map>_nor_default.pop and the like).
	pop="$G/custom/mvm/population/$m.pop"
	[[ -e $pop ]] || pop="$(ls "$G/custom/mvm/population/${m}"_*default.pop 2>/dev/null | head -n 1 || true)"
	python3 "$HERE/matalk.py" "$W/dumps/$m.json" "$m" "$G/custom/mvm/maps_translation/$m.cfg" \
		"$pop" "$W/out" > /dev/null
	echo "$m: $(grep -c '^	"[0-9]*" {' "$W/out/$m.cfg") edits"
	live="$G/custom/mvm/ma-talk/$m.cfg"
	python3 "$HERE/pace.py" "$W/dumps/$m.json" "$m" "$G/custom/mvm/maps_translation/$m.cfg" \
		"$pop" "$W/pace" "$live"
done
python3 "$HERE/table.py" "$W/out" "$ROT" > "$W/table.md"
{ echo; echo "## Second pass (pace.py)"; echo; python3 "$HERE/pace.py" --table "$W/pace"; } >> "$W/table.md"
