# Machine Attacks only server

The DE and VA servers on titan-mm-eu-1 and titan-mm-us-1 run Machine Attacks only since 21 Dec 2026
(titantf/titan#1193). Before that they ran the old Multi-Mod modes as "x1000". They are set up like
HK 2 MvM ([MvM x1000 server](README.md#mvm-x1000-server)), with the same `TITAN_PLUGINS`, `TITAN_SM_STOCK`,
`TITAN_HUB_PLUGINS`, 32 slots and 10 defenders. Their copies of the MvM hub plugins (`comcycle`,
`mvm_mobileupgrades` ...) sit in `plugins/disabled/archive/hub-aot/` and `hub-dev/`, which setup also
searches; they are the same builds as HK 2's `plugins/disabled/hub/`. These lines of `server.env` differ:

```bash
TITAN_HOSTNAME="titan.tf DE | Machine Attacks"   # "titan.tf VA | Machine Attacks" on titan-mm-us-1
TITAN_MAP=mvm_ma_ep1_3_v4
TITAN_GAMEMODES=mvm
TITAN_MVM_DEFENDERS=10
```

The rotation is [`rotations/ma.txt`](rotations/ma.txt): the Machine Attacks episodes of `mvm.txt`, in the
same order. `titan-episodes` changes to the next episode when one ends. `sv_tags` come from TF2 and
titan-server (`24/7,fast,mvm,titan`), the same as HK 2.

```bash
sudo cp /srv/titan/src/game/server/rotations/ma.txt /etc/titan/mapcycle.txt
sudo /srv/titan/src/game/server/setup.sh --restart
```

Plugin updates keep coming through `plugin-pull@x1000` (the instance name only names the sources file,
which pins the same release as HK 2). The old drop-in `titan-tf2.service.d/infra3-startmap.conf` (a
whole `ExecStart` with `+map cp_orange_transport_alpha3`) was removed in the switch, as HK 2 has none:
the unit from `setup.sh` starts on `TITAN_MAP` through `boot-map.sh`. A copy is in
`/srv/titan/state/backup-1193-20261221/`.

`TITAN_PLUGINS` must list `titan-revives` (#901). The release follower only updates plugins a server
already has, and setup moves every titan plugin it is not told to load into `plugins/disabled/`, so
without it a setup run turns revive markers off. The line was added to `server.env` on all seven servers
on 21 Dec (they had the hand-copied file only).

On titan.tf the two servers have an empty registry `alias` and the tag `mvm` (admin servers page). The
site then names them by their live hostname, as the alias field only takes a connect address now.
