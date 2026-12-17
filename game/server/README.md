# titan game servers: install and update

One script sets up a titan TF2 server from a bare Ubuntu 22.04 machine, and the same script
updates it in place. Nothing is copied by hand.

```bash
# new or existing server, as root
curl -fsSL https://raw.githubusercontent.com/titantf/titan/main/game/server/setup.sh | sudo bash
# later updates (same result)
sudo /srv/titan/src/game/server/setup.sh            # --ref <branch|sha>, --restart, --no-restart
```

On a new cloud VM, pass [`cloud-init.yml`](cloud-init.yml) as custom data and the server sets
itself up on first boot (log: `/var/log/titan-setup.log`, then `/srv/titan/setup.log`).

## What it installs

| Part | Where | Notes |
|---|---|---|
| TF2 dedicated server (app 232250) | `/srv/tf2/server` | user `tf2`; updated before every start and by the hourly check when nobody is on |
| This repo, sparse (`game/`, `packages/game-contract`) | `/srv/titan/src` | checked out at `--ref` (default `main`); the commit is in `/srv/titan/build/COMMIT` |
| Metamod, SourceMod 1.12, REST in Pawn | `tf/addons` | from `game/vendor/lock.json`, sha256 checked (`game/scripts/vendor.sh install`) |
| Plugins | `tf/addons/sourcemod/plugins` | compiled at setup with the pinned compiler (`vendor.sh fetch compiler`, `game/scripts/compile.sh`, warnings are errors): `titan-mapfetch` and `titan-chattag` ([Chat tag](#chat-tag-and-wording)) plus `TITAN_PLUGINS`; stock SourceMod plugins from `TITAN_SM_STOCK`; any other `.smx` is moved to `plugins/disabled` |
| `server.cfg`, `mapcycle.txt` | `tf/cfg` | written from `/etc/titan/server.env` and `/etc/titan/mapcycle.txt`: cheats off, uploads and server downloads off, FastDL `https://zeus.titan.tf/tf/`. RCON listens on TCP on the game port and is protected by its generated password and the cloud firewall (no TCP rule for the game port); `sv_rcon_whitelist_address 127.0.0.1` only spares local scripts from failed-login bans. titan-server blanks `rcon_password` a minute after each map start (website RCON goes through the Game API), so rcon works only in that first minute; the scripts count players with `players.py` (the public server query, sent to the VM's own address because TF2 ignores it on 127.0.0.1) instead |
| Secrets | `/srv/titan/secrets` (root, 600) | `rcon` (generated once), `join` (empty: no join password), optional `api-token` |
| Admins | `/srv/titan/admins/titan-admins.list` | one SteamID64 per line, kept only on the VM; written as group `titan-admins` (all flags except root `z` and rcon `m`, immunity 90), the same as the Renown servers |
| MvM missions | `tf/scripts/population` | the Machine Attacks popfiles from `game/custom/mvm/population` ([MvM x1000 server](#mvm-x1000-server)) |
| Map helper | `/srv/titan/bin/mapfetch.py`, `titan-mapfetch.service` | maps on demand, below |
| systemd | `titan-tf2`, `titan-mapfetch`, `titan-tf2-update.timer` | plus a daily log and map clean-up (`/etc/cron.d/titan-tf2-clean`) |

The firewall is the cloud's (Azure NSG): UDP only on the game port (never TCP: RCON listens on
TCP there), and SSH only from admin addresses. The script opens no ports. Any daily on/off
schedule is set on the VM in the cloud, not here.

For a production server, pin the commit: `TITAN_REF=<sha>` (or `--ref <sha>`) and the `curl`
URL at that sha instead of `main`, so a push to `main` does not reach the server's root shell on
its next setup run.

`setup.sh` runs as root, but everything it writes under `/srv/tf2` (SteamCMD, the Metamod and
SourceMod install, plugins, configs, maps) is written by the `tf2` user. Root keeps only
`/srv/titan`, `/etc/titan` and systemd: root downloads and checks the vendor archives into
`/srv/titan/vendor-cache`, and `tf2` installs from there. As a second guard it stops (exit 3) when
a folder on the way, or anything under `tf/addons` or `tf/cfg`, is a symbolic link (a stock
install has none). Remove the link and run it again. Files that older versions left owned by
root are given back to `tf2` once (only with `fs.protected_hardlinks` on, the Ubuntu default).

### Settings: `/etc/titan/server.env`

Written with defaults on the first run and never overwritten (new keys are appended). Edit it and
run `setup.sh` again.

| Key | Default | |
|---|---|---|
| `TITAN_HOSTNAME` | `titan.tf \| Test Server` | |
| `TITAN_PORT`, `TITAN_MAXPLAYERS`, `TITAN_MAP` | `27015`, `24`, `ctf_2fort` | The public x1000 and MvM servers run `32` slots, the most TF2 takes without `-unrestricted_maxplayers` (do not use that flag). Slots are a start argument: a change needs `--restart`, a map change is not enough. Check `systemctl cat titan-tf2` for a drop-in that sets its own `ExecStart`, because it wins over this file. At 32 on x1000 keep the edict guard loaded ("Edict guard" below). `TITAN_MAP` is the map of a first start only, see "The next map" |
| `TITAN_PLUGINS` | `titan-api titan-law titan-modes titan-server titan-chat titan-maps titan-seasonal titan-mvm` | the set that is safe without a Game API key; `titan-admin` is skipped while there is no key (`secrets/api-token` and `TITAN_API_URL`; it kicks every player without ban data), and built when the key is installed in the same run |
| `TITAN_SUPPLY` | `1` (not written to the file) | supply drops, vaults, chests, faucets and oddities: `setup.sh` adds `titan-supply` whenever `TITAN_PLUGINS` has `titan-economy` or `titan-consumables`; `0` keeps it off |
| `TITAN_SM_STOCK` | the `keep` list of `game/vendor/stock-plugins.json` plus `mapchooser nominations rockthevote` | |
| `TITAN_MAP_CAP_GB` | `15` | most space downloaded maps may take |
| `TITAN_MIN_FREE_PCT` | `20` | share of the disk that stays free after a download |
| `TITAN_MAP_MAX_MB` | `600` | biggest single map download (compressed) |
| `TITAN_MAP_MAX_BSP_MB` | `2048` | biggest single map after decompressing; bigger is refused while decompressing |
| `TITAN_API_URL` | unset | Game API base URL, used with `secrets/api-token` |
| `TITAN_LOCK` | `1` | load `titan-lock` (below); `0` only on a production server that wants sprays and map server commands |
| `TITAN_MODE` | empty | `x1000`: the TF2x1000 game mode (weapon stats x1000, `plugins/tf2x1000.sp`, stats from `configs/x1000.default.txt`) with tf2attributes 1.7.5.1 (release build, sha256 pinned in `setup.sh`). tf2attributes has no 64-bit build, so this mode runs the 32-bit server (`srcds_run`). It also sets up RTD (`!rtd`): RTD 2.5.5 (Phil25's release zip, sha256 pinned in `setup.sh`) with its perks and phrases into `plugins/disabled/rtd.smx`, and `cfg/sourcemod/plugin.rtd.cfg` from this repo; with `TITAN_GAMEMODES=0` or `mvm` it also goes into `plugins/` (loads on every map), with `1` the game mode config loads it |
| `TITAN_GAMEMODES` | `0` | `1`: the old Hub's game modes, see [Game modes](#game-modes-old-hub); `mvm`: the MvM server's map configs and cash regen, see [MvM x1000 server](#mvm-x1000-server) |
| `TITAN_HUB_PLUGINS` | empty | the old Hub's and Multi-Mod server's always-on plugins to load, by name from `plugins/disabled/hub/`, `plugins/disabled/` or `plugins/disabled/archive/{multi-mod,aot,freak-fortress}/`, see [Hub plugins](#hub-plugins) |
| `TITAN_MVM_DEFENDERS` | `6` | most human defenders (RED) on MvM maps, `6` to `10`; written to `cfg/titan-mvm.cfg` (run from `server.cfg`) as TF2's own `tf_mvm_defenders_team_size`, with `tf_mvm_max_connected_players 10`, through `sm_cvar`; leave room for the robots in `TITAN_MAXPLAYERS` (10 + 22 = 32). titan-mvm scales the robots to the human defenders on `mvm_` maps: 6 play as designed, fewer take robot health and damage down, more add robot health (`titan_mvm_scale*` convars, docs/game/CONVARS.md) |

### Lock-down

titan-server sets `sv_allowupload 1`, `sv_allowdownload 1` and `sv_allow_point_servercommand always`
on every map. That fits production, not an open test server that loads community maps from FastDL.
`titan-lock` (`plugins/titan-lock.sp`) hooks those cvars and `sv_cheats` and puts them straight back
to `0`, `0`, `disallow` and `0`, logging once per map when something changed them.

### Chat tag and wording

Chat lines that had a tag in the old plugins start with `titan.tf | `: command answers and errors.
Rewards, level-ups, drops, unboxes and game events had none, so they have none (`Titan_PrintPlain` in
`include/titan/common/chat.inc`). Our own plugins write the tag (`TITAN_TAG` in
`include/titan/common/tag.inc`); stock and third-party plugins have `[SM]` in their code, so
`titan-chattag` (`plugins/titan-chattag.sp`, always loaded) changes the tag on the way to the players.
Server log, error log and console keep `[SM]`, scripts read it there.

titan's own words for votes, nominate, rtv and menus are in `tf/addons/sourcemod/translations/`:
setup.sh installs them over the stock files on every run, so edit them here, not on the server. The
colour names in them (`{titanblue}`...) work in chat only. A player with another game language reads
SourceMod's own translation, with the same tag.

### The Game API key

Put the server token in `/srv/titan/secrets/api-token` (root, 600), set `TITAN_API_URL`, add the
plugins that need the key to `TITAN_PLUGINS`, delete `tf/addons/sourcemod/data/sqlite/titan_local.sq3`
(the offline queue) unless it should reach production, and run `setup.sh`. `api.cfg` is written
from those; it is never in git.

## Maps on demand

The FastDL holds thousands of maps (over 80 GB compressed), far more than a server's disk, so a
server keeps only:

- its rotation (`/etc/titan/mapcycle.txt`): every missing rotation map is fetched at setup;
- maps someone asked for, until the cap needs the room.

When `changelevel` (console or rcon), `sm_map`, `sm_setnextmap`, `sm_votemap` (admins) or
`sm_nominate` names a map that is not on disk, the `titan-mapfetch` plugin holds the command, the helper
downloads `<map>.bsp.bz2` (and its navigation mesh `<map>.nav.bz2`) from FastDL, and the command
runs again once the map is there. A map that
is not on FastDL, too big, or does not fit is refused with a chat message and nothing changes. A
missing map set with `sm_setnextmap` becomes the next map once it is there, and the map change waits
for it. Admins can prefetch with
`sm_fetchmap <map>`. Downloads run one at a time; a request that comes meanwhile waits in a queue
(at most 16) instead of being refused.

Map votes (Ultimate Mapchooser) work the same way. SourceMod refuses UMC's `SetNextMap` for a map
that is not on disk, so `sm_nextmap` would stay empty and the game would go to the first map of its
own `cfg/mapcycle.txt` instead. The plugin takes the winner from UMC's `UMC_OnNextmapSet` forward,
downloads it first in the queue and tells everyone. The map change waits for it: the game's
end-of-map `changelevel` and UMC's own change are held, with a chat line every 10 seconds, and go to
the winner once it is on disk. If the download fails, the server stays on the current map (it
becomes the next map) and the chat says why.

Workshop maps never come from the FastDL. The Hub's `umc_mapcycle.txt` lists them as
`"workshop_<id>" { "display" "<map> (Group)" }`; when one of the commands above (or `sm_fetchmap`)
names such a map by its name, in any letter case and with or without the group suffix, the plugin
runs it again with the id (`workshop/<id>`, or `workshop_<id>` for `sm_nominate`), and the game
downloads the map from the Steam Workshop before it loads (`[TF Workshop] ... download queued`).
`workshop_<id>` and `workshop/<id>` work as typed. A map already on disk under exactly the typed
name loads from disk. `sm_workshopmaps` (change-map flag) lists every Workshop name the plugin knows
with its id; it rereads the map cycle and the Workshop folder at most every 10 seconds. A name that
is not on disk, not on FastDL and not in the Workshop list gets "no map has that name on this
server, the titan FastDL or the Workshop map list".

Players without the change-map admin flag can only make the server fetch a map of the mapcycle,
through `sm_nominate`, once per `titan_mapfetch_player_cooldown` seconds (default 60); any other
name goes to `nominations.smx`, which refuses it. A player's download message goes only to that
player; admin and console downloads are announced to everyone.

### The next map

The map that was chosen is the map that loads (titantf/titan#714). In this order: an admin's change
(`sm_map`, the admin menu, `changelevel`), then the newest of a map vote (also RTV) and
`sm_setnextmap`, then the first nomination when no vote used it, then the rotation (maps that are not
on disk are skipped). `titan-mapfetch` does this on every server, with the stock map vote and with UMC
(UMC keeps its nominations and groups to itself).

After a won MvM mission TF2 asks for `mvm_decoy` on every tick, and SourceMod puts the next map in
only once. The plugin sends every ask to the chosen map and drops the ones that are left over on the
new map. At the end of a game the change waits for a stock map vote that still runs (a vote without a
winner goes on to the next map), for a download and for an admin's `sm_map`. A change to any other map
than the next one or the game's own pick is never stopped.

The plugin keeps the running map and the chosen next map in
`tf/addons/sourcemod/data/titan-map.txt`. After a crash, a restart or an update `titan-tf2.service` asks
`bin/boot-map.sh` for the map to start on: the chosen next map, else the map that was running.
`TITAN_MAP` is for a first start, for a map that is gone, for a workshop map (it cannot be the first
map) and for a map that was started 3 times in 10 minutes. The server also starts on `TITAN_MAP` when
`boot-map.sh` or its file is missing or broken.

```bash
journalctl -u titan-tf2 | grep -E 'boot map:|next map:|map change|map started:|leftover'   # which map and why
```

The helper (`mapfetch.py`, listening on 127.0.0.1 only):

- downloads to a temp file and checks the length, the MD5 against the FastDL ETag (when it is a plain
  MD5), the bzip2 CRCs and the BSP header and lump bounds, and only then renames it into `maps/`,
  so a half file never loads; the same goes for the map's `.nav`, which MvM robots and bots need
  (without it the wave never starts: "No Nav Mesh" in the log). A map already on disk without a nav
  gets it on the next `ensure` or `rotation`; a nav FastDL does not have is asked again after a day
  (`TITAN_NAV_RETRY_S`). Decompression stops past `TITAN_MAP_MAX_BSP_MB` or when the disk
  would drop under half the free-space floor, so a small file that expands to many GB cannot fill the disk;
- keeps downloaded maps (with the navs it downloaded) under `TITAN_MAP_CAP_GB` and the disk at least `TITAN_MIN_FREE_PCT` % free,
  dropping the least recently played downloaded maps first;
- never deletes stock maps or anything it did not download, nor a map in the rotation, the current
  map or the next map. When room cannot be made it deletes nothing and refuses.

```bash
sudo -u tf2 python3 /srv/titan/bin/mapfetch.py status          # cap, use, downloaded maps
sudo -u tf2 python3 /srv/titan/bin/mapfetch.py ensure <map>    # fetch now
sudo -u tf2 python3 /srv/titan/bin/mapfetch.py evict           # apply the cap now
journalctl -u titan-mapfetch                                   # what it fetched and evicted
```

The FastDL's firewall lets the game's own user agent through, which the helper uses.

## Anti-cheat

Setup installs StAC 6.4.0 (titantf/titan#614, [sapphonie/StAC-tf2](https://github.com/sapphonie/StAC-tf2),
pinned release) with the extensions it needs on every server. It only watches: detections go to
`addons/sourcemod/logs/stac/` and to admins in the server console, and nobody is kicked or banned by it.
The settings are `game/server/cfg/stac.cfg`, installed again on each run. x1000 weapons and the MvM
plugins change fire rates, speed and view angles, which a strict setting would take for cheats. Its
`webcon` extension is left out.

## MvM x1000 server

Mann vs. Machine with TF2x1000, up to 10 defenders, and the Machine Attacks campaign (redmyclan's
story in hamn's New Version remakes, `game/custom/mvm/README.md`) in the rotation.
`/etc/titan/server.env`:

```bash
TITAN_MODE=x1000
TITAN_MAXPLAYERS=32        # 10 humans + 22 robots
TITAN_MVM_DEFENDERS=10
TITAN_MAP=mvm_decoy
TITAN_GAMEMODES=mvm
TITAN_HUB_PLUGINS="... cash comcycle mvm_killfeed mvm_mobileupgrades ..."
```

Keep `titan-mvm` in `TITAN_PLUGINS` (it is in the default set). Then copy the ready rotation, the
stock MvM maps, the Machine Attacks maps (fetched from FastDL at setup) and the normal maps Attack on
Teufort runs, and run setup:

```bash
sudo cp /srv/titan/src/game/server/rotations/mvm.txt /etc/titan/mapcycle.txt
sudo /srv/titan/src/game/server/setup.sh --restart
```

Setup installs the Machine Attacks popfiles into `tf/scripts/population` on every server, and the
upgrade stations of episodes 7 and 8 (`scripts/ma_pu`) and two soundscapes next to them; titan-mvm
picks a random mission of the current map from them and the stock ones (file names in any case:
`mvm_TrainHouse_Expert.pop` is a mission of `mvm_trainhouse`). On `mvm_` maps `/mission` (or
`/missions`) opens a menu of the map's missions by difficulty with their wave counts (titantf/titan#683).
A pick starts a yes/no vote on TF2's vote panel (NativeVotes; a SourceMod vote without it) between
waves only; it passes with 60% of the votes cast (`titan_mvm_mission_vote_percent`), a failed vote
blocks the next for 60 s (`titan_mvm_mission_vote_cooldown`), and a vote that passes after a wave began
switches when that wave ends. An admin with the change-map flag (override `titan_mvm_mission`)
switches at once; `titan_mvm_mission_vote 0` leaves the switch to admins. The new mission starts at
wave 1. On Attack on Teufort maps `/mission` is AOT's own menu. The 10 defenders are TF2's
own limits (`tf_mvm_defenders_team_size 10`, `tf_mvm_max_connected_players 10` in
`cfg/titan-mvm.cfg`), so no plugin moves players between teams. Setup rewrites that file on every
run; the same two set by hand in `cfg/sourcemod/sourcemod.cfg` run later and win, so remove them
there once setup writes them.

`TITAN_GAMEMODES=mvm` (titantf/titan#590) builds `titan-mapconfigs` and installs
`game/custom/mvm/map-cfg` as `cfg/sourcemod/map-cfg`, replaced as a whole on each run:

- x1000 stays on for the stock and community MvM maps: `unload_gamemodes.cfg` loads `tf2x1000` and
  sets `tf2x1000_enabled 1` on every map.
- Machine Attacks maps (`mvm_ma_*`, also `mvm_machine_attacks_*` and `ma_*`) run with stock weapon
  stats: their configs set `tf2x1000_enabled 0` and unload `tf2x1000`.
- Cash regen, as on the old titan MvM servers: `cash` (`sm_addcash`) and `comcycle` from
  `plugins/disabled/hub/` (server archive) in `TITAN_HUB_PLUGINS`; setup installs
  `game/custom/mvm/cfg/comcycle.cfg` (`sm_addcash @humans 500`), which `comcycle` runs every
  10 seconds (`sm_comcycle_time`).
- The old titan MvM votes (titantf/titan#603), built from `plugins/` with the old sources ported to
  SourceMod 1.12: `mvm_restart_wave` (`/voterestart`, during a wave), `mvm_jumptowave` (`/wave <n>`)
  and `mvm_speedmode` (`/ready`, `/votespeed`, `/voteskip`, `/voteready`: every player is readied
  after each wave). They use NativeVotes: setup loads `nativevotes` from `plugins/disabled/hub/`
  without it being in `TITAN_HUB_PLUGINS`, only when its sha256 matches `game/vendor/plugins.json`.
  `plugins/include/nativevotes.inc` is NativeVotes 1.1's include (Powerlord, GPL-3.0); two `return`s
  of void calls are dropped for the 1.12 compiler. A hub plugin of the same name as one built here
  (these three, `titan-mapconfigs`) is not copied over the build.
- Attack on Teufort 1.4.1 (titantf/titan#612, [AttackonTeufort/AOT](https://github.com/AttackonTeufort/AOT),
  pinned release): Mann vs. Machine on TF2's normal maps. `aot.smx` is always loaded; a `cp_`, `pl_`,
  `koth_`, `ctf_` or `arena_` map of the rotation becomes an MvM map while it loads, and `mvm_` maps are
  left alone. Each map's mission is in `configs/aot/maps/<map>.ini`; its settings are
  `game/custom/mvm/cfg/aot.cfg`. AOT keeps its own robot balance, so titan-mvm scales only `mvm_` maps.
  `sm_servertype` says which of the three runs: "MvM", "Attack on Teufort" or "Machine Attacks".
  `/voterestart` uses AOT's own wave restart there. A map without a navigation mesh stays a normal map:
  put only maps with one into the rotation.
- rafmod refuses every `tf_mvm_popfile` in the first ten seconds of a map on a fresh server. titan-mvm
  holds such a command back until those seconds are over, else the map's default mission runs.
- `mvm_headshots` (titantf/titan#593): a player's hitscan bullet to a robot's head is a critical hit,
  as on the old titan MvM servers. Not for robots, sentries or melee.
- `translationhook` (titantf/titan#593): English story subtitles on the Machine Attacks maps, on
  screen and in chat, from `game/custom/mvm/maps_translation/<map>.cfg` (installed into
  `configs/maps_translation/`). The AcceptInput offset is SourceMod's own, so the old
  `gamedata/translationhook.txt` (offset 37, TF2 now has 39) is not used.

## Game modes (old Hub)

The old titan Hub ran every game mode on one server: on each map, a loader ran the configs in
`cfg/sourcemod/map-cfg/` whose file name starts the map name (`dodgeball/tfdb_.cfg` for `tfdb_*`,
`classwars/arena_.cfg` for `arena_*`, and so on), and those configs loaded that mode's plugins from
`plugins/disabled/<mode>/`. `TITAN_GAMEMODES=1` brings that back:

- `plugins/titan-mapconfigs.sp` is the loader (myst's Map Configs, self-contained). On every map it
  runs `map-cfg/unload_gamemodes.cfg` first, then every matching config in path order.
- `game/custom/hub/map-cfg` is installed as `cfg/sourcemod/map-cfg`, replaced as a whole on each run.
- The plugins themselves are third-party builds from the server archive and are not in this repo.
  They are installed once into `plugins/disabled/` (setup.sh never moves anything inside it), with
  their extensions, gamedata, translations and plugin configs added only where missing.
- Exception: WarioWare (`warioware_redux_v6rc`) comes from pinned releases, replaced on every run
  with `TITAN_MODE=x1000`: gemidyne MicroTF2 v6.0.0 (`plugins/disabled/warioware/AS-MicroTF2.smx`,
  `data/microtf2`, phrases) and tf_econ_data 0.19.1.8 (`plugins/disabled/tf_econ_data.smx` and its
  gamedata). Its TF2Items extension is the build `game/vendor/lock.json` pins (limetech's 1.6.4-hg279
  stopped loading after the 23 Nov 2026 TF2 update, titantf/titan#593). The gamedata of MicroTF2 and
  TF2Items is this repo's (`gamedata/microtf2.txt`, `tf2.items.txt`): the release's EquipWearable offset is one
  slot off for today's 32-bit server (440, not 439), checked against `bin/server_srv.so` on 15 Dec
  2026. The map comes from FastDL like any other.

- Also replaced on every run with `TITAN_MODE=x1000` (titantf/titan#593): TF2 Utils 1.5.1.2
  (`plugins/disabled/tf2utils.smx` and its gamedata, pinned release) and `plugins/disabled/tf2x10.smx`,
  built from `plugins/tf2x10.sp` without SteamTools and Updater, with its `configs/x10.default.txt` and
  `x10.vshff2.txt` (titantf/Freak-Fortress-x10).

- Freak Fortress 2 (`vsh_` and `ff2_` maps, titantf/titan#626) is FF2 Rewrite 1.3.319 (Batfoxkid) with
  its Blitzkrieg, Epic Scout and Gray Mann packs, pinned releases replaced on every run with
  `TITAN_MODE=x1000` into `plugins/disabled/freakfortress/`. The boss list is
  `data/freak_fortress_2/characters.cfg` and titan's boss balance `configs/freak_fortress_2/*.cfg`,
  both from this repo (the release's configs with titan's values, marked `// titan`). The three packs
  get titan's health and rage curves times their own ratio to the release's standard boss, so Blitzkrieg
  stays a five-life boss and Gray Mann keeps his cash-menu rage. Titan Launcher's Freak Fortress pack
  (`mode-ff2`, titantf/titan#629) is built from the same two files: every file FF2 Rewrite sends for
  the listed bosses, plus the arena dome, so a new boss lands in the pack with its config. The release's
  player weapon rebalance (`loadout.cfg`, `weapons_*.cfg`) stays out: x10 is the only one. tf2x10 builds
  its FF2 code with `plugins/include/freak_fortress_2.inc`, so it leaves the boss team's weapons alone.
  `plugins/vshbots_move.sp` (the bots' walking, built into `freakfortress/` and `deathrun/`) finds
  `vshbots_logic` in its subfolder; the archive's build never did. Valve's own `vsh_maul` and
  `vsh_outburst` run as official VS Saxton Hale (`map-cfg/vsh/`), without FF2.

- TF2Ware is TF2Ware Ultimate (titantf/titan#636), a VScript map loaded from the workshop by id
  (`workshop_3413262999`, map `tf2ware_ultimate_fix`; never on FastDL, so it keeps updating). Its script
  starts rounds only with its author's plugin, which holds `sv_cheats 1` and fights titan-lock, so
  `plugins/titan-ware.sp` (built with `TITAN_GAMEMODES=1`, always loaded) answers it with cheats off. The
  game plays without its speed-ups. The old `tf2ware2_a4` and `mw_tf2ware` are gone.

The configs set `hostname` and cvars per mode, as the Hub did; `server.cfg` runs again on every map,
so the server's own name comes back on maps without a mode config.

## Hub plugins

The old Hub also loaded a set of plugins on every map (field of view, killstreaks, pets, the game
mode map vote...). Their builds sit in `plugins/disabled/hub/` (server archive, like the game modes).
`TITAN_HUB_PLUGINS` names the ones to load; setup.sh copies them into `plugins/`, installs
`game/custom/hub/cfg/*.cfg` into `cfg/sourcemod/` and the Hub's map cycle as `tf/umc_mapcycle.txt`.

With `umc-core` in the list, Ultimate Mapchooser replaces the stock map vote: `mapchooser`,
`nominations` and `rockthevote` go to `plugins/disabled/`. `!nominate` and `!rtv` then offer maps by
game mode. Votes can offer maps that are not on disk; `titan-mapfetch` downloads the winner before
the change ("Maps on demand" above). Map names in `umc_mapcycle.txt` must match the FastDL file
names letter for letter: the FastDL is case-sensitive (`jump_quba`, not `jump_QuBA`).

The set on the public x1000 server:

```
unrestricted_fov umc-core umc-nominate umc-rockthevote umc-endvote umc-endvote-warnings
umc-echonextmap umc-mapcommands umc-timelimits umc-votecommand umc-adminmenu killstreak sheens
footprints pets_tf2 gravestones engipads EdictLimiter extendmap votemute voicepitch spec
list_disconnections adminsmite tf2spafixer tf_botclassfix GiveBotsMoreCosmetics workshopbrowserstrip
setspawn SetSpell GiveItem
```

plus the set of the old Multi-Mod server (titantf/titan#593):

```
tf_tauntem default-dance smugdance idlesystem gamevoting nativevotes supersprayhandler preventnsfwsprays
trailgun GiveBotsMoreWeapons TF2_DrivableVehicles tfforceholidays destroybuildings necromash balls
BeMerasmus wheelofdoom dynamictargeting pose rainbowglow noisemaker specialragdolls buildinghats
win-panel tradechat bot_crash_fix csrd_bot_swap SendFileExploitFixV2 tf2-comp-fixes voiceannounce_ex
voice_amount downloadtable_statistics listcmd nuke addcond tf2_modelmanager
```

and `clientprefs adminhelp` in `TITAN_SM_STOCK`. setup.sh looks for a name in `plugins/disabled/hub/`,
then `plugins/disabled/`, then `plugins/disabled/archive/multi-mod/`, `archive/aot/` and
`archive/freak-fortress/` (`tf2_modelmanager`, `!mm`, reads `configs/tf2modelmanager/`). `trailgun` needs
the VPhysics extension: setup-addons.sh installs the pinned build (gaejuck/vphysics v1.0.0-r100) when the
list names it. `GiveBotsMoreWeapons` stays always-on: some mode configs unload it for their map.

### Edict guard

The engine has 2048 edicts and hands a freed one out again only about a second later. On x1000,
rockets, pipes, syringes, ragdolls and drops can free several hundred a second, so a full server can
crash with `ED_Alloc: no free edicts` while far fewer are in use (a 32-player bot test did, titantf/titan#730).
`titan-server` counts the edicts freed in the last 1.3 s and publishes the number as
`titan_edicts_locked`: `Titan_EntityRoom()` counts them as used, so titan's cosmetic and loot spawns
stop early. While fewer than 256 edicts are really free it refuses new projectiles, drops, ragdolls
and effects (a DHooks detour of `CEntityFactoryDictionary::Create`, in the `tf2.titan` gamedata), and
it clears dropped weapons and ammo packs while fewer than 640 are free. Other classes are never
refused: the game crashes on some (a map light's beam during a round restart). Edict Limiter's own
spawn block never triggers on our servers, so do not rely on `ed_lowedict_block_threshold`.
`sm_edicts` shows the numbers and the refused spawns; each map's highest use is in the SourceMod
log (`Edicts on this map: up to ...`). Titan's own cosmetic and loot spawns stop earlier, at 400
free (`TITAN_ENTITY_RESERVE`), so that room stays for the game. Every 5 s it also removes loadout
weapons nobody holds (`titan_fix_orphan_weapons`, titantf/titan#39): a player the engine cannot hand
a weapon to leaves one in the world on every spawn and resupply.
`tf2-comp-fixes` has every fix off by default. `tf_econ_data` and `tf2items_giveweapon` stay out of the
list: the mode configs load them and `unload_gamemodes.cfg` unloads them.

The public MvM server also loads the set of the old MvM and Machine Attacks servers (titantf/titan#593):

```
fc customvotes gamevoting gravestones overflow mvm_norefunds dynamictargeting default-dance smugdance
tf_econ_data idlesystem supersprayhandler preventnsfwsprays tf_tauntem
```

`fc` is the bunny hop. The titan plugins read the AFK state from `idlesystem`; without it nobody counts as
AFK. `blockweapons_ma` stays in `plugins/disabled/`: the Machine Attacks map configs load it. `default-dance`
and `smugdance` need their models and sounds in `tf/` too, the same files as on the FastDL.
Left out there: `stuckdetector` (knows only maps named `machine_attacks`), `comcycle2` (same as `comcycle`),
`sm_crashhelper` (Accelerator sends the crash reports), `TF2MvMBotControl` (its own notes say it can crash) and
`weddings` (needs MySQL: its tables cannot be made in a local SQLite file).

`unrestricted_fov` (`!fov <n>`) is built from `plugins/unrestricted_fov.sp` when the list names it, not
copied from the archive: the old build threw "Tracker stack is out of bounds" (titantf/titan#593).
So is `addcond` (`plugins/addcond.sp`): the old build threw when anything but a player touched a trigger.

Left out on purpose: `updater`, `UpdateCheck` and `auto_steam_update` (download and run code; setup.sh
and tf2-update.sh do updates), `sbpp_*` (titan-admin owns bans), `discord*` and `calladmin` (webhook
secrets; titan has `!report`), plugins that titan plugins replace (`serverhop`: its list points to
retired servers, `chat-processor`, `default_prefix`, `ignore` (needs chat-processor), `mapconfigs`,
`mostactive`, `core`, `base`, `role`), plugins that a game mode config loads itself (`rtd`: on x1000 see
`TITAN_MODE`; `tf_econ_data`, `tf2items_giveweapon`), and ones that do not work here: `ioncannon_alt`
(its buy command reads Counter-Strike money and throws on TF2), `thriller` (signature not found),
`roll_giveaway` and `gamedescoverride` (need SteamTools, which has no current build), `maprate` and
`weddings` (need MySQL), `sourcescramble_manager` (needs the Source Scramble extension),
`achievement_mod` (unlocks Steam achievements), `spraytracenomenu` (`supersprayhandler` has
`sm_spraytrace`) and `plugin_mangler` (admin tool only).

TF2Items (`GiveItem`, `default-dance`, `smugdance`) is in the pinned runtime (`docs/game/VENDOR.md`).
`engipads` requires the old core's library `titan`, which `titan-law` registers too. setup.sh
installs `game/tf/addons/sourcemod/data/*.cfg` (`projectile_replacer` stops on a map without its cfg).

## Rolling back

`setup.sh --ref <older sha>` installs an older commit. The previous plugin build stays in
`/srv/titan/build.old` until the next run.

## Plugin updates without a restart (plugins.titan.tf)

A build host publishes compiled `.smx` files; each server pulls them and stages them for the next map
change. Nothing changes the map, reloads plugins or restarts the server: SourceMod reloads a plugin whose
file changed when the map changes. For a change to `titan-api.smx` (other plugins depend on it) a
restart is still the safe way.

- Publish (build host, key in `/srv/pool/secrets/r2-plugin-builds`, write access to the
  `titan-plugin-builds` bucket only): `python3 game/scripts/plugin-upload.py --target titan --version <sha> out/*.smx`.
  It uploads the files, then `plugins/<target>/manifest.json` (name, sha256, size per file).
  `--list` shows earlier manifests; `--restore <stamp>` makes one live again.
- Serve: Worker `titan-plugin-builds` at `https://plugins.titan.tf`, GET/HEAD only, answers only the
  game server IPs listed in its code; files are cached at the edge, the manifest never is.
- Pull (server, as `tf2`): `plugin-pull.py --target titan --plugins-dir <tf>/addons/sourcemod/plugins`
  downloads only changed files, checks size and sha256, swaps them in by rename and keeps the previous
  files in `<tf>/addons/sourcemod/plugin-pull-backup/<time>/` (last 5). `--dry-run`, `--status`,
  `--rollback` (puts back the files the last pull replaced). It never deletes a plugin.
- Install (timer OFF): `sudo sh game/server/plugin-pull-install.sh <instance> <target> <plugins dir>`.
  Turn on with `sudo systemctl enable --now plugin-pull@<instance>.timer` (every 5 min), off with
  `disable --now`. Logs: `journalctl -u plugin-pull@<instance>`.

`setup.sh` still moves any `.smx` that is not in `TITAN_PLUGINS`/`TITAN_SM_STOCK` to `plugins/disabled`,
so publish only plugins the server's settings list, or a later setup.sh run turns them off.

### GitHub Releases as the source

Each titantf plugin repo builds itself on GitHub (`titantf/.github` `sourcemod-plugin.yml`) and publishes a
release: the `.smx` files, a zip and `manifest.json` (sha256 of every file). The release `plugins-stable` of
a repo holds the manifest that servers follow. `--target github` uses these instead of plugins.titan.tf, with
the same staging, backups and rollback. Use one of the two sources per plugins folder, not both.

**Production uses pinned lines** (`<repo> <tag> sha256=<sha256 of its manifest.json>`) until the attestation check
below is in use: until it has passed on a server against a real titantf release. No `stable` line on a live server before.

- Install: `sudo sh game/server/plugin-pull-install.sh <instance> github <plugins dir>`. Timer and updates
  start off. It also puts the GitHub CLI (pinned by sha256) into `/usr/local/lib/plugin-pull`. List the repos in
  `/etc/plugin-pull/<instance>.sources` (`plugin-sources.example`), set `updates on` there and enable the timer.
- Off: `updates off` in that file. It is read on every run.
- Only `.smx` files that are already in `plugins/` are replaced, and each repo only its own plugins (`REPOS`
  in `plugin_github.py`; add a new server plugin there). Configs, gamedata and translations are not touched:
  the log names the gamedata and translations that differ, `setup.sh` installs those.
  A titan release whose plugins need new phrases or gamedata needs `setup.sh` first, so turn titan on last.
- Do not list `Weapon-Multipliers` on a server that `setup.sh` built: the `tf2x10` and `tf2x1000` of that repo need
  the TF2Items extension, the builds in `game/server/plugins` do not.
- `delay <minutes>`: a release is taken only after this server has seen it unchanged for that long.
- Pin: `<repo> <tag> sha256=<sha256 of its manifest.json>`. Nothing changed on GitHub reaches the server then, and
  nothing else is checked: look at the release before you pin it.
  `gh release download <tag> -R titantf/<repo> -p manifest.json -O - | sha256sum`.
- Any line without `sha256=` needs the release's `manifest.sigstore.json`: GitHub's signed statement that this
  `manifest.json` was made by `titantf/.github` `sourcemod-plugin.yml` for that repo, from its default branch, on a
  GitHub-hosted runner. `gh attestation verify` checks it before any plugin is downloaded. It needs no token, but it
  does need `tuf-repo.github.com` and `tuf-repo-cdn.sigstore.dev`. No gh, no attestation, a wrong one or no network:
  that line is refused, the other lines go on. A repo that renames its default branch needs a change in `MAIN`.
- Roll back one server: `sudo -u tf2 python3 /usr/local/lib/plugin-pull/plugin-pull.py --target github
  --sources /etc/plugin-pull/<instance>.sources --plugins-dir <plugins dir> --rollback`, then change the map.
  It undoes the last pull (all repos in it). Those releases are not pulled again (`held.json` in the backup folder).
- Roll back every server: in the repo set the variable `PLUGINS_STABLE_HOLD=true` and run its release workflow
  by hand with `promote` set to the older tag.
- With `titan` in the file, the stable release also replaces plugins that `setup.sh` built from another commit.
  Set `updates off` before testing such a build.

The sha256 shows that a download is whole. The attestation shows that the shared workflow built it from the default
branch, so a release made or edited by hand is refused. It does not stop somebody who can push to that branch, and it
does not stop an older attested release being put back. A plugin can do anything the game server's user can. So
keep 2FA and branch protection on the repos, keep the delay, and pin the repos that rarely change.
Tests: `python3 game/server/plugin_github_test.py`.
