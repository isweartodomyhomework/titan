# Machine Attacks talk timing

Makes the waits between story lines on the Machine Attacks maps shorter, without changing the map files
([#715](https://github.com/titantf/titan/issues/715)). The plugin `titan-matalk` reads one file per map from
`game/custom/mvm/ma-talk/` and changes the map's entity list before the map spawns.

| File | What it does |
| --- | --- |
| `gen.sh` | Fetches each map of the MvM rotation from FastDL and runs the two scripts below. Run it on a build VM |
| `bspio.py` | Reads a map file: its entities (also when they are LZMA-packed), and the length of its packed sounds |
| `matalk.py` | Sorts every delayed output into talk and gameplay, shortens only the waits between story lines, writes the edits (`<map>.cfg`) and a report (`<map>.json`) |
| `table.py` | The table of all maps from the reports, as posted on #715 |

## The rules

- A talk line is a `game_text` that is shown. These maps have no voice lines, so only text timing changes.
- A wait between two lines gets shorter only when nothing but text, music, sound or effects happens inside it.
  A robot spawn, door, boss, objective, damage, other logic, or a target switched on and later off around it
  keeps the wait as it is.
- The new wait is fade in (0.5 s) + reading time (0.8 s + 1 s per 14 letters, at least 2.5 s) + 0.3 s. It is
  never longer than the old wait and never shorter than the last sound or effect inside it.
- Everything after a line keeps its distance to that line, so what waited for the talk comes sooner by
  exactly the time saved, and the order of events never changes.
- Text fades drop to 0.5 s; each line stays on screen until the next one replaces it, never shorter than before.

## A map goes live

```sh
bash game/tests/missions/ma-talk/gen.sh /tmp/ma-talk mvm_ma_ep8_3_v4
```

Play the map with bots from wave 1 to the end with the plugin and its file (the mission test in
`game/tests/missions`). Only when that passes, copy `out/<map>.cfg` to `game/custom/mvm/ma-talk/`. The plugin
skips any edit whose old value is no longer in the map, so a new map version is never half changed; run `gen.sh`
again for it. `titan_matalk_enabled 0` turns it off from the next map on.
