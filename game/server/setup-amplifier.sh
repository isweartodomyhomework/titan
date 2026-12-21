#!/usr/bin/env bash
# Part of step 4 of setup.sh where Amplifier runs (TITAN_GAMEMODES 1 or mvm): its model, gibs and materials
# (game/server/amplifier-files.txt, titantf/titan#1345). Without them on disk Amplifier.sp keeps the Dispenser
# model; the MvM servers had them only from the old archive (tf/custom/titan-mvm-archive), the Machine Attacks
# and x1000 servers not at all. Sourced by setup.sh (it uses the variables and helpers that setup.sh defines),
# never run alone. Root fetches each file from the FastDL into the vendor cache and checks its git blob hash,
# then tf2 copies it into tf/custom/titan-amplifier. A failed download is logged and skipped, it never stops setup.
amp_blob() { { printf 'blob %d\0' "$(stat -c %s "$1")"; cat "$1"; } | sha1sum | cut -c1-40; }
amp_cache=$VENDOR_CACHE/titan-amplifier amp_dst=$TF/custom/titan-amplifier amp_n=0 amp_bad=0
mkdir -p "$amp_cache"
amp_rows=$(grep -v '^#' "$G/server/amplifier-files.txt" | tr -d '\r' | awk -F'\t' 'NF == 3 { print $1 "\t" $3 }' | sort -u)
while IFS=$'\t' read -r sha p; do
	[[ -n $p ]] || continue
	if ! [[ $sha =~ ^[0-9a-f]{40}$ && $p =~ ^(materials|models)/[a-z0-9_./-]+$ && $p != *..* ]]; then
		say "titan-amplifier: bad amplifier-files.txt line for $p, skipped"; continue
	fi
	amp_n=$((amp_n + 1)); f=$amp_cache/$p
	if [[ ! -f $f || $(amp_blob "$f") != "$sha" ]]; then
		mkdir -p "${f%/*}"
		curl -fsSL --retry 3 -A "Half-Life 2" "https://zeus.titan.tf/tf/$p.bz2" 2>>"$LOG" | bzip2 -dc >"$f.part" 2>>"$LOG" && mv -f "$f.part" "$f"
		rm -f "$f.part"
		[[ -f $f && $(amp_blob "$f") == "$sha" ]] || { rm -f "$f"; amp_bad=$((amp_bad + 1)); echo "titan-amplifier FAILED: $p" >>"$LOG"; }
	fi
done <<<"$amp_rows"
chmod -R a+rX "$amp_cache" || true
while IFS=$'\t' read -r sha p; do
	if [[ -n $p && -f $amp_cache/$p ]]; then tf2_install -D "$amp_cache/$p" "$amp_dst/$p"; fi
done <<<"$amp_rows"
say "Amplifier model (#1345): $((amp_n - amp_bad)) of $amp_n files in tf/custom/titan-amplifier$([[ $amp_bad == 0 ]] || echo ", $amp_bad download or hash FAILED (see $LOG)")"
