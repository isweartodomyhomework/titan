#!/usr/bin/env bash
# Default Titan content (titantf/titan#53): the emotes, trails and voice-like item sounds in
# configs/titan/content-defaults.txt ("<sha256>  <path>" lines, made by scripts/game/content-defaults.ts
# from the Titan Core pack). titan-server (content.sp) adds each of them the server has to the downloads
# table at map start, so every player downloads them on join, with or without Titan Desktop.
# setup.sh calls defaults_fetch (root downloads into the vendor cache and checks every sha256) and
# defaults_install (tf2 copies them into tf/custom/titan-defaults) in step 2+3. Sourced by setup.sh, never
# run alone: it uses G, TF, LOG, VENDOR_CACHE, say and as_tf2 from there. A failed download is logged and
# skipped, it never stops setup. The game mounts tf/custom folders when it starts, so the first install
# loads with the restart in step 8 (or the next one when players are on).

DEFAULTS_LIST=$G/tf/addons/sourcemod/configs/titan/content-defaults.txt
DEFAULTS_URL=https://downloads.titan.tf/content/core

# The paths of the cached files that are missing or fail their sha256, from a sha256sum -c list.
defaults_failed() {
	sha256sum -c "$1" 2>/dev/null | awk -v c="$2/" 'index($0, c) == 1 && /: FAILED/ {
		s = substr($0, length(c) + 1); sub(/: FAILED.*$/, "", s); print s }' || true
}

defaults_fetch() {
	local c=$VENDOR_CACHE/defaults sum p n=0 bad want todo cfg
	[[ -f $DEFAULTS_LIST ]] || { say "titan-defaults: no $DEFAULTS_LIST, skipped"; return 0; }
	mkdir -p "$c" && want=$(mktemp) && todo=$(mktemp) && cfg=$(mktemp) \
		|| { say "titan-defaults: no cache folder or temp file, skipped"; return 0; }
	while read -r -u 3 sum p; do
		[[ -z $sum || $sum == //* ]] && continue
		if [[ $sum =~ ^[0-9a-f]{64}$ && $p =~ ^(materials|sound)/[A-Za-z0-9_./-]+$ && $p != *..* ]]; then
			echo "$sum  $c/$p" >>"$want"; n=$((n + 1))
		else
			say "titan-defaults: bad line for $p, skipped"
		fi
	done 3<"$DEFAULTS_LIST"
	# Only the files the cache lacks (or that changed) are downloaded, 8 at a time, then checked again.
	defaults_failed "$want" "$c" >"$todo"
	while read -r p; do
		printf 'url = "%s/%s"\noutput = "%s/%s"\n' "$DEFAULTS_URL" "$p" "$c" "$p"
	done <"$todo" >"$cfg"
	if [[ -s $todo ]]; then
		say "titan-defaults: downloading $(wc -l <"$todo") of $n files"
		curl -fsSL --retry 3 --create-dirs --parallel --parallel-max 8 -K "$cfg" >>"$LOG" 2>&1 || true
		defaults_failed "$want" "$c" >"$todo"
		while read -r p; do rm -f "$c/$p"; done <"$todo"
	fi
	bad=$(wc -l <"$todo")
	chmod -R a+rX "$c" || true
	if [[ $bad == 0 ]]; then
		say "titan-defaults: $n files ready"
	else
		say "titan-defaults: $((n - bad)) of $n files ready, $bad download or sha256 FAILED (see $LOG)"
		head -n 20 "$todo" | while read -r p; do echo "titan-defaults FAILED: $p" >>"$LOG"; done || true
	fi
	rm -f "$want" "$todo" "$cfg"
	return 0
}

# As tf2: copy each listed file the cache has into tf/custom/titan-defaults (install -C leaves unchanged
# files alone) and delete the files there that the list no longer names. A listed file whose download
# failed keeps its installed copy.
defaults_install() {
	local c=$VENDOR_CACHE/defaults d=$TF/custom/titan-defaults n
	[[ -f $DEFAULTS_LIST && -d $c ]] || return 0
	[[ -d $d ]] || say "titan-defaults: new folder $d, the game loads it when it next starts"
	n=$(grep -v '^//' "$DEFAULTS_LIST" | as_tf2 bash -c '
		c=$1 d=$2 n=0
		declare -A keep
		while read -r sum p; do
			[[ $sum =~ ^[0-9a-f]{64}$ && $p =~ ^(materials|sound)/[A-Za-z0-9_./-]+$ && $p != *..* ]] || continue
			keep[$p]=1
			if [[ -f $c/$p ]] && install -C -D -m 644 "$c/$p" "$d/$p"; then n=$((n + 1)); fi
		done
		mkdir -p "$d"
		find "$d" -type f -printf "%P\n" | while read -r p; do [[ -n ${keep[$p]:-} ]] || rm -f "$d/$p"; done
		find "$d" -mindepth 1 -type d -empty -delete
		echo "$n"' bash "$c" "$d" 2>>"$LOG") || true
	say "titan-defaults: ${n:-0} files in $d"
	return 0
}
