# Memes vs Machines missions (potato.tf)

Missions from the **Memes vs Machines** events of Potato's MvM servers (potato.tf) and Moonlight
MvM, taken from [potato-tf/MemesAssets](https://github.com/potato-tf/MemesAssets) at commit
[`2ae979c`](https://github.com/potato-tf/MemesAssets/tree/2ae979c3a537f72d52f7e1a712604991dc79f3fb)
(titantf/titan#962). All credit goes to the mission writers below, to Potato and to Moonlight.

These files are under the **GNU GPL v3** ([LICENSE](LICENSE), the pack's own licence), not the repo's
AGPL-3.0 licence. The source is the repo linked above. They are removed on request, by opening an
issue on titantf/titan.

## What is here

Only missions that played every wave to the end on a copy of the live MvM server (the #708 mission
test, 20 Dec 2026) and need no file the players lack (the #805 asset check): every map is already on
the servers and every popfile names only stock models, sounds and icons, so nothing new is downloaded.

| Mission | Map | Written by |
|---|---|---|
| Stacked Deck | `mvm_area_52_rc3` | not named in the file |
| Chili Sabotage | `mvm_hideout_b3` | CreatorForce |
| Float WTF Mk Two F | `mvm_isolation_rc3` | not named in the file |
| Power Palooza | `mvm_meltdown_rc5` | Ultimaximus (Operation Starched Silliness, 2021), potato.tf fix |
| Extended Deadline | `mvm_sequoia_rc4` | Crinitus, precache plugin by JugadorXEI |
| TF2wood | `mvm_sequoia_rc4` | not named in the file |
| Shadows | `mvm_shadows_b3` | not named in the file |
| Circuit Board Torture | `mvm_sharp_rc9` | CreatorForce, ColonelBarrage, Herple Nerp |
| Mayfield Heights | `mvm_silentsky_rc4` | Crinitus |
| Pisses on the Moon | `mvm_spacepost_rc1` | UltimentM, precache plugin by JugadorXEI |
| Pepper Boys | `mvm_trainyard_rc3d` | HeRp-A-dErP-a-NErp |
| Bison Barrage | `mvm_waterfront_rc3` | theAgamer11 |
| Dihydrogen Monoxide | `mvm_waterfront_rc3` | not named in the file |

Notes:

- `robot_giant_potato.pop` and `robot_potm_potato.pop` are the pack's `robot_giant.pop` and
  `robot_potm.pop`, renamed so they never replace TF2's stock `robot_giant.pop` or the older
  `robot_potm.pop` of `population-community/`. The missions' `#base` lines follow the new names. That
  is the only change; the files are otherwise as released (line endings LF).
- Extended Deadline and Mayfield Heights show two missing-texture robot icons on purpose (a joke of
  the missions).
- Power Palooza spawns map props through the sigsegv extension (`PointTemplates`), which the MvM
  servers load.

`game/server/setup.sh` installs this folder as `tf/custom/potato-memes`. The game reads `tf/custom`
folders in name order before `tf/scripts/population`, so these copies win over the older ones in
`tf/custom/titan-mvm-archive` and `population-community/`.

Missions of the pack that failed the test, or need new files on FastDL, are listed with the reason on
titantf/titan#962.
