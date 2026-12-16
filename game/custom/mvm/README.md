# Machine Attacks (MvM missions)

**Machine Attacks** is the Mann vs. Machine story campaign made by **redmyclan**. titan runs the
**New Version** remakes of its 21 episode maps by **hamn** (titantf/titan#643), from hamn's
GameBanana pages. All credit for the maps and missions goes to the two of them and the Machine
Attacks team. The files here are kept as released, with LF line endings; only two upgrade files were
edited (`mvm_pu_engineer.txt`, `mvm_pu_demoman.txt`: one wrong attribute name each, titantf/titan#643).

- `population/`: the 21 mission files (popfiles), one per map. They `#base` only the stock
  `robot_standard.pop` and `robot_giant.pop`. `game/server/setup.sh` installs them into
  `tf/scripts/population/` on every server, and `titan-mvm` picks a random mission of the current
  map from these and the stock popfiles. Players vote for another mission of the map with `/mission`
  (titantf/titan#683).
- `population-community/`: missions of the old titan MvM servers' community maps (titantf/titan#59), by their
  original authors, with the templates they `#base`. Installed into the same folder. Missions that need
  the sigsegv extension, or that have a wave no robot can spawn for, are left out.
- `scripts/ma_pu/`: the upgrade stations that episodes 7 and 8 switch to, one per class. The maps
  name them (`SetCustomUpgradesFile`), so the server needs them in `tf/scripts/ma_pu/`; players get
  the same files from the FastDL. The game sends a bought upgrade as its place in the file and skips
  an entry with an unknown attribute, so a player with an older copy must see the same order: never
  insert, remove or move an entry, and add a new or repaired one at the end.
- `scripts/soundscapes_*.txt`: the soundscapes of episodes 10 and 10b, installed into `tf/scripts/`.
- `map-cfg/` (with `TITAN_GAMEMODES=mvm`): x1000 on by default, off on Machine Attacks maps, which
  run with stock weapon stats (titantf/titan#590). `mvm_ma_ep13_3_v3.cfg` is hamn's own config of
  episode 13.
  Their configs also load `blockweapons_ma` (titantf/titan#593). `unload_gamemodes.cfg` runs on every map and
  keeps `sig_perf_sendprop_optimize` off, a memory leak of the sigsegv extension (titantf/titan#691).
- `configs/customvotes.cfg` (with `TITAN_GAMEMODES=mvm`): the `!votemoneyregen` vote of the old Machine
  Attacks servers.
- `cfg/comcycle.cfg` (with `TITAN_GAMEMODES=mvm`): the cash regen of the old titan MvM servers,
  500 cash to every human every 10 seconds through the `cash` and `comcycle` hub plugins.
- `maps_translation/` (with `TITAN_GAMEMODES=mvm`): the English subtitles, shown by
  `game/server/plugins/translationhook.sp`. One file per map; each line is
  `"<targetname>_<hammer id>" "<text>"`, at most 255 bytes of text. The ids are those of hamn's
  maps. The source is https://github.com/titantf/Machine-Attacks-Subtitles.
- The maps (`mvm_ma_ep1_3_v4` to `mvm_ma_ep16b_3_v6`) and their nav meshes are on the FastDL
  (`https://zeus.titan.tf/tf/maps/`) and come down on demand; `game/server/rotations/mvm.txt` is the
  ready MvM rotation. Episode 11's `healthbar11.nut` is inside the map, so it is not here.
