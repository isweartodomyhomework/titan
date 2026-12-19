#!/usr/bin/env bash
# Part of step 4 of setup.sh with TITAN_GAMEMODES=mvm: the VScript files that MvM map configs run with
# script_execute (titantf/titan#905). Sourced by setup.sh, never run alone: it uses the variables and
# helpers that setup.sh defines.

# A map's own packed scripts win over loose files of the same name, so a fix is never a replacement
# file: it is a new titan_*.nut that the map's config runs. Only titan_ files are installed or counted.
as_tf2 mkdir -p "$TF/scripts/vscripts"
mvm_vscripts=0
for f in "$G"/custom/mvm/vscripts/titan_*.nut; do
	[[ -e $f ]] || continue
	tf2_install "$f" "$TF/scripts/vscripts/"
	mvm_vscripts=$((mvm_vscripts + 1))
done
say "MvM map script guards: $mvm_vscripts files in tf/scripts/vscripts"
