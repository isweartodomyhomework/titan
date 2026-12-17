#!/usr/bin/env bash
# Prints the map TF2 starts on (titantf/titan#714). titan-tf2.service runs it as tf2 before the server:
#
#   boot-map.sh <boot map> <tf folder>
#
# titan-mapfetch keeps data/titan-map.txt: the running map and the next map somebody chose. After a
# crash, a restart or an update the server starts on the chosen next map, else on the map that ran.
# TITAN_MAP, the boot map, is for a first start, for a map that cannot be started, and for a map
# that was started 3 times in 10 minutes (it crashes the server). Only the map goes to stdout; the
# reason goes to stderr, which is the journal.
set -u
boot=$1 tf=$2
data=$tf/addons/sourcemod/data
starts=$data/titan-map-starts.txt
now=$(date +%s)

say() { echo "boot map: $*" >&2; }
get() { sed -n "s/^$1=//p" "$data/titan-map.txt" 2>/dev/null | head -n 1 | tr -d '\r'; }
try() { # <map> <reason>
	[[ -n $1 ]] || return 1
	# a workshop map needs Steam first, so it cannot be the first map
	[[ $1 =~ ^[A-Za-z0-9_.-]{1,63}$ && $1 != *..* ]] || { say "cannot start on '${1//[^A-Za-z0-9_.\/-]/?}'"; return 1; }
	if [[ ! -s $tf/maps/$1.bsp ]]; then
		timeout 300 python3 "$(dirname "$0")/mapfetch.py" ensure "$1" >&2 || true
		[[ -s $tf/maps/$1.bsp ]] || { say "$1 is not on this server"; return 1; }
	fi
	if (($(awk -v m="$1" -v t=$((now - 600)) '$1 > t && $2 == m' "$starts" 2>/dev/null | wc -l) >= 3)); then
		say "$1 was started 3 times in 10 minutes, not again"; return 1
	fi
	map=$1 why=$2
}

map=$boot why="first start, TITAN_MAP"
if [[ -s $data/titan-map.txt ]]; then
	try "$(get next)" "chosen next map: $(get why)" || try "$(get map)" "the map that was running" || why="TITAN_MAP, nothing better"
fi
say "$map ($why)"
if mkdir -p "$data" && { tail -n 9 "$starts" 2>/dev/null; echo "$now $map"; } >"$starts.new"; then mv -f "$starts.new" "$starts"; fi
echo "$map"
