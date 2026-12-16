#!/usr/bin/env bash
# Add-ons from upstream releases, pinned by sha256: StAC, RTD, WarioWare, Freak Fortress 2, Attack on Teufort and VPhysics.
# setup.sh calls addons_fetch in step 2+3 (downloads, before the game stops) and addons_install in step 4 (after
# its own plugins). Sourced by setup.sh, never run alone: it uses the variables and the pinned, say, tf2_install,
# as_tf2 helpers that setup.sh defines.

# Supply drops, vaults, chests, faucets and oddities go with the item plugins (titantf/titan#39), also on a
# server whose settings file is older than them. TITAN_SUPPLY=0 in that file keeps them off.
addons_supply() {
	local all=" $TITAN_PLUGINS "
	[[ ${TITAN_SUPPLY:-1} == [01] ]] || { say "bad TITAN_SUPPLY in $ENV (0 or 1)"; exit 2; }
	if [[ ${TITAN_SUPPLY:-1} == 0 ]]; then
		TITAN_PLUGINS=${all// titan-supply / }
	elif [[ $all != *" titan-supply "* && ( $all == *" titan-economy "* || $all == *" titan-consumables "* ) ]]; then
		TITAN_PLUGINS+=" titan-supply"
	fi
}

addons_fetch() {
	local u
	# Every server: StAC 6.4.0 (sapphonie), the anti-cheat, with the extensions it needs (titantf/titan#614).
	A_STAC=$(pinned https://github.com/sapphonie/StAC-tf2/releases/download/v6.4.0/stac.zip 470752bd23d3df010eabd7bc4783ebc3c2dac02969e748ef5cbe65e1f911c7b5) || exit 1
	# TITAN_GAMEMODES=mvm: Attack on Teufort 1.5.0, Mann vs. Machine on normal maps (titantf/titan#612).
	if [[ $TITAN_GAMEMODES == mvm ]]; then
		A_AOT=$(pinned https://github.com/AttackonTeufort/AOT/releases/download/v1.5.1/aot-1.5.1.zip 0da6eb9613df1b95873be255a6dfec2a6b544664477a648e1957a5e2abc85f96) || exit 1
	fi
	# TITAN_MODE=x1000: RTD 2.5.5 (Phil25): rtd.smx with its perks and phrases, all from the one release zip.
	if [[ $TITAN_MODE == x1000 ]]; then
		X_RTD=$(pinned https://github.com/Phil25/RTD/releases/download/2.5.5/rtd-2.5.5.zip eeab7a400b77f43b14a91df1d2c5b200c1826cb66c8eedaad0b1a1eee000dcc7) || exit 1
	fi
	# TITAN_GAMEMODES=1 on x1000: WarioWare (gemidyne MicroTF2 v6.0.0, map warioware_redux_v6rc, last
	# upstream release) and tf_econ_data 0.19.1.8 (nosoop; the archive's gamedata has outdated offsets), which
	# it requires. Its TF2Items extension is the one game/vendor/lock.json pins (vendor.sh installs it): the
	# limetech 1.6.4-hg279 build stopped loading after the 23 Nov 2026 TF2 update (titantf/titan#593).
	# MicroTF2's gamedata comes from this repo, checked against the server binary (gamedata/microtf2.txt).
	if [[ $TITAN_MODE == x1000 && $TITAN_GAMEMODES == 1 ]]; then
		W_ZIP=$(pinned https://github.com/gemidyne/microtf2/releases/download/v6.0.0/warioware.zip 17bf4e6f3bb1ebc217b6b865097d9fecd7d169e0b9816e31e9fd18f1be3aa68b) || exit 1
		u=https://github.com/nosoop/SM-TFEconData/releases/download/0.19.1.8
		W_ECON=$(pinned "$u/tf_econ_data.smx" bcabda17e600c5bd878872abbc81945e2d84091f40974cd9b3b0de59714eb369) || exit 1
		W_ECON_GD=$(pinned "$u/tf2.econ_data.txt" 252616eb4d70e6da88029702fa69ab51f68611e7a5c01557bd2f52b8020fc1a6) || exit 1
	fi
	# TITAN_GAMEMODES=1 on x1000: Freak Fortress 2 Rewrite 1.3.319 (Batfoxkid, release of 9 Dec 2026, GPL-3.0)
	# and its three boss packs, for the vsh_ and ff2_ maps (titantf/titan#626).
	if [[ $TITAN_MODE == x1000 && $TITAN_GAMEMODES == 1 ]]; then
		u=https://github.com/Batfoxkid/Freak-Fortress-2-Rewrite/releases/download/1.3.319
		F_NEW=$(pinned "$u/New-Install-Package-1.3.319.zip" 08ce8ab9d53809f1f5d7b8fb899d73ee1e481973f690bf03bdfbe5eeeccc48a4) || exit 1
		F_BLITZ=$(pinned "$u/Blitzkrieg-DLC.zip" ec849e7c718960ebfd0523186f00bea8c5697fb9c3663a73865b46cc30335d05) || exit 1
		F_SCOUT=$(pinned "$u/Epic-Scout-DLC.zip" 831ab484224573e6c671b400ad31caf5e1545c60fdbe8e3cc9df89727b29bbd0) || exit 1
		F_GRAY=$(pinned "$u/Gray-Mann-DLC.zip" 0a70b6673a5b6d1b54526c1fb6308f96453e2bf7eeab05ae48ccec54c3884a34) || exit 1
	fi
	# TITAN_GAMEMODES=1: TF2 Utils 1.5.1.2 (nosoop, GPL-3.0, release of 9 Dec 2026). The archive's build has
	# outdated gamedata, so every mode that needs it failed.
	if [[ $TITAN_MODE == x1000 && $TITAN_GAMEMODES == 1 ]]; then
		u=https://github.com/nosoop/SM-TFUtils/releases/download/1.5.1.2
		U_SMX=$(pinned "$u/tf2utils.smx" 5e5245674c987ba4493bf0b56b8a5cf857671c70431d6368152e8c5a0fd9c0e8) || exit 1
		U_GD=$(pinned "$u/tf2.utils.nosoop.txt" 2b25355214dde7aec76d349e65daf6feb14ab165ba3855f4fa8f5b720d796ebb) || exit 1
	fi
	# trailgun in TITAN_HUB_PLUGINS (32-bit x1000 server): VPhysics 1.0.0-r100 (gaejuck's build of asherkin's
	# extension, release of 28 Nov 2026). The archive's build no longer loads on today's TF2 (titantf/titan#593).
	if [[ $TITAN_MODE == x1000 && " $TITAN_HUB_PLUGINS " == *" trailgun "* ]]; then
		u=https://github.com/gaejuck/vphysics/releases/download/v1.0.0-r100-d060fe3
		V_TGZ=$(pinned "$u/vphysics-v1.0.0-r100-d060fe3-linux.tar.gz" f465b50b5624b348c5cf09a48ac5510265e97c30fe29260bb22775701ea5ce28) || exit 1
	fi
}

addons_install() {
	local w ws p d a f s x
	# StAC watches and logs (addons/sourcemod/logs/stac), it never bans or kicks: server/cfg/stac.cfg says why.
	# SteamWorks only where the server has none; webcon stays out, nothing here serves web pages over rcon.
	a=$BUILD/stac; rm -rf "$a"; unzip -qo "$A_STAC" -d "$a"; chmod -R a+rX "$a"
	tf2_install "$a/plugins/stac.smx" "$SM/plugins/"; want+="stac.smx "
	tf2_install "$a/extensions/connect.ext.2.tf2.so" "$a/extensions/conplex.ext.so" "$a/extensions/sourcetvmanager.ext.2.tf2.so" "$SM/extensions/"
	[[ -f $SM/extensions/SteamWorks.ext.so ]] || tf2_install "$a/extensions/SteamWorks.ext.so" "$SM/extensions/"
	tf2_install "$a"/gamedata/{connect.games,conplex.games,sourcetvmanager.games,stac}.txt "$SM/gamedata/"
	tf2_install "$a/translations/stac.phrases.txt" "$SM/translations/"
	tf2_install "$G/server/cfg/stac.cfg" "$TF/cfg/sourcemod/"
	# Attack on Teufort (A_AOT): always loaded, it changes a normal map while the map loads and idles on mvm_.
	# Its settings are custom/mvm/cfg/aot.cfg (setup.sh installs them), without its Updater link.
	if [[ -n ${A_AOT:-} ]]; then
		a=$BUILD/aot; rm -rf "$a"; unzip -qo "$A_AOT" -d "$a"; chmod -R a+rX "$a"
		as_tf2 mkdir -p "$SM/configs/aot/maps" "$TF/scripts/population"
		tf2_install "$a/addons/sourcemod/plugins/aot.smx" "$SM/plugins/"; want+="aot.smx "
		tf2_install "$a/addons/sourcemod/configs/aot/missions.cfg" "$SM/configs/aot/"
		tf2_install "$a"/addons/sourcemod/configs/aot/maps/*.ini "$SM/configs/aot/maps/"
		tf2_install "$a"/scripts/population/*.pop "$TF/scripts/population/"
	fi
	# RTD (!rtd, the Pocket RTD item): rtd.smx, perks and phrases from the pinned release (X_RTD), cvars
	# from this repo (on, no Updater). With TITAN_GAMEMODES=1 map-cfg/load_base.cfg loads
	# plugins/disabled/rtd.smx on each map; with 0 and mvm nothing would, so it also goes into plugins/.
	if [[ -n ${X_RTD:-} ]]; then
		rm -rf "$BUILD/rtd"; unzip -qo "$X_RTD" -d "$BUILD/rtd"; chmod -R a+rX "$BUILD/rtd"
		tf2_install "$BUILD/rtd/plugins/rtd.smx" "$SM/plugins/disabled/"
		tf2_install "$BUILD/rtd/configs/rtd2_perks.default.cfg" "$SM/configs/"
		tf2_install "$BUILD"/rtd/translations/rtd2*.phrases.txt "$SM/translations/"
		tf2_install "$G/custom/hub/cfg/plugin.rtd.cfg" "$TF/cfg/sourcemod/"
		if [[ $TITAN_GAMEMODES != 1 ]]; then tf2_install "$BUILD/rtd/plugins/rtd.smx" "$SM/plugins/"; want+="rtd.smx "; fi
	fi
	# WarioWare (W_ZIP): game/custom/hub/map-cfg/minigame/warioware loads disabled/tf_econ_data and
	# disabled/warioware/AS-MicroTF2 on warioware_redux_ maps; AS-MicroTF2 loads the tf2items extension.
	if [[ -n ${W_ZIP:-} ]]; then
		w=$BUILD/warioware; rm -rf "$w"; mkdir -p "$w"   # unzip -d makes one level only
		unzip -qo "$W_ZIP" -d "$w/mtf2"; chmod -R a+rX "$w"
		ws=$w/mtf2/rel/tf/addons/sourcemod
		as_tf2 mkdir -p "$SM/plugins/disabled/warioware" "$SM/data/microtf2"
		tf2_install "$ws/plugins/AS-MicroTF2.smx" "$SM/plugins/disabled/warioware/"
		tf2_install "$ws"/data/microtf2/*.txt "$SM/data/microtf2/"
		for p in "$ws"/translations/microtf2.phrases.txt "$ws"/translations/*/microtf2.phrases.txt; do
			d=$(dirname "$SM/translations/${p#"$ws/translations/"}"); as_tf2 mkdir -p "$d"; tf2_install "$p" "$d/"
		done
		tf2_install "$G/tf/addons/sourcemod/gamedata/microtf2.txt" "$SM/gamedata/"
		tf2_install "$W_ECON" "$SM/plugins/disabled/"
		tf2_install "$W_ECON_GD" "$SM/gamedata/"
	fi
	# Freak Fortress 2 (F_NEW and the boss packs): map-cfg/freakfortress/vsh_.cfg loads it from
	# plugins/disabled/freakfortress. data/freak_fortress_2 gets the release's maps.cfg and modifiers.cfg and this
	# repo's characters.cfg (the boss list); never loadout.cfg or weapons_*.cfg, whose weapon rebalance would stack
	# on tf2x10's x10 one. Boss configs: the release's, then this repo's over them (titan's balance). Models,
	# materials and sounds go into tf/ (FastDL has the same files). gamedata/ff2.txt is this repo's (setup.sh).
	if [[ -n ${F_NEW:-} ]]; then
		f=$BUILD/ff2; rm -rf "$f"; mkdir -p "$f"
		for a in "$F_NEW" "$F_BLITZ" "$F_SCOUT" "$F_GRAY"; do unzip -qo "$a" -d "$f"; done; chmod -R a+rX "$f"
		p=$f/New-Install-Package/addons/sourcemod; d=$SM/plugins/disabled
		as_tf2 mkdir -p "$d/freakfortress" "$d/deathrun" "$SM/configs/freak_fortress_2" "$SM/data/freak_fortress_2" "$SM/translations/ru"
		tf2_install "$p"/plugins/*.smx "$d/freakfortress/"
		tf2_install "$p"/data/freak_fortress_2/{maps,modifiers}.cfg "$G/tf/addons/sourcemod/data/freak_fortress_2/characters.cfg" "$SM/data/freak_fortress_2/"
		tf2_install "$f"/*/addons/sourcemod/configs/freak_fortress_2/*.cfg "$SM/configs/freak_fortress_2/"
		tf2_install "$G"/tf/addons/sourcemod/configs/freak_fortress_2/*.cfg "$SM/configs/freak_fortress_2/"
		tf2_install "$p/translations/ff2_rewrite.phrases.txt" "$G/tf/addons/sourcemod/translations/goomba.phrases.txt" "$SM/translations/"
		tf2_install "$p/translations/ru/ff2_rewrite.phrases.txt" "$SM/translations/ru/"
		for a in "$f"/*/; do for x in models materials sound scripts; do [[ -d $a$x ]] && as_tf2 cp -r "$a$x" "$TF/"; done; done
		# x10's own configs (titantf/Freak-Fortress-x10): vsh_.cfg sets sm_tf2x10_setmod vshff2.
		tf2_install "$G"/tf/addons/sourcemod/configs/x10.{default,vshff2}.txt "$SM/configs/"
		# The bots' walking plugin, built here (plugins/vshbots_move.sp): deathrun's copy has the same bug.
		s=$BUILD/sm/addons/sourcemod/scripting
		"$s/spcomp64" "$G/server/plugins/vshbots_move.sp" -i"$s/include" -E -O2 -v0 -o"$f/vshbots_move.smx" >>"$LOG" 2>&1 \
			|| { say "vshbots_move compile FAILED (see $LOG)"; exit 1; }
		tf2_install "$f/vshbots_move.smx" "$d/freakfortress/"; tf2_install "$f/vshbots_move.smx" "$d/deathrun/"
	fi
	# TF2 Utils (U_SMX): map-cfg/load_base.cfg, freakfortress, mannvsmann and scp load plugins/disabled/tf2utils.
	if [[ -n ${U_SMX:-} ]]; then
		tf2_install "$U_SMX" "$SM/plugins/disabled/"
		tf2_install "$U_GD" "$SM/gamedata/"
	fi
	# TITAN_GAMEMODES=mvm: the settings of the old MvM servers' vote plugins (titantf/titan#593). The
	# builds are in plugins/disabled/hub, TITAN_HUB_PLUGINS names them.
	[[ $TITAN_GAMEMODES == mvm ]] && tf2_install "$G/custom/mvm/configs/customvotes.cfg" "$SM/configs/"
	[[ " $TITAN_HUB_PLUGINS " == *" gamevoting "* ]] && tf2_install "$G/tf/cfg/sourcemod/gamevoting.cfg" "$TF/cfg/sourcemod/"
	# VPhysics (V_TGZ) for trailgun; SourceMod loads it when trailgun asks for it.
	if [[ -n ${V_TGZ:-} ]]; then
		rm -rf "$BUILD/vphysics"; mkdir -p "$BUILD/vphysics"; tar -xzf "$V_TGZ" -C "$BUILD/vphysics"; chmod -R a+rX "$BUILD/vphysics"
		tf2_install "$BUILD/vphysics/addons/sourcemod/extensions/vphysics.ext.2.tf2.so" "$SM/extensions/"
	fi
	# titan's wording and colours for votes, nominate, rtv and menus (titantf/titan#682), over the stock phrase
	# files on every run. setup.sh copies SourceMod's own translations after this, only where a file is missing.
	as_tf2 mkdir -p "$SM/translations"
	tf2_install "$G"/tf/addons/sourcemod/translations/{basevotes,common,core,funvotes,mapchooser,nativevotes,nominations,rockthevote,ultimate-mapchooser}.phrases.txt "$SM/translations/"
}
