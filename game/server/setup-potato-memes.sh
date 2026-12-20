#!/usr/bin/env bash
# Part of step 4 of setup.sh: Potato's Memes vs Machines missions (titantf/titan#962, GPL-3.0, credits in
# game/custom/mvm/potato-memes/README.md). Sourced by setup.sh, never run alone: it uses the variables and
# helpers that setup.sh defines.

# The folder goes in as tf/custom/potato-memes. The game reads tf/custom folders in name order before
# tf/scripts/population, so these copies win over older ones in tf/custom/titan-mvm-archive. A popfile
# that left the repo leaves the server too.
potato_src=$G/custom/mvm/potato-memes
potato_dst=$TF/custom/potato-memes
as_tf2 mkdir -p "$potato_dst/scripts/population"
tf2_install "$potato_src/LICENSE" "$potato_src/README.md" "$potato_dst/"
for f in "$potato_dst"/scripts/population/*.pop; do
	if [[ -e $f && ! -e $potato_src/scripts/population/${f##*/} ]]; then
		as_tf2 rm -f -- "$f"
	fi
done
tf2_install "$potato_src"/scripts/population/*.pop "$potato_dst/scripts/population/"
say "Memes vs Machines missions: $(find "$potato_dst/scripts/population" -name 'mvm_*.pop' | wc -l) popfiles in tf/custom/potato-memes"
