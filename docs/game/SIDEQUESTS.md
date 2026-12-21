# Side quests (#865, #670, #1084, #1085, #1089, #1090, #1092)

Short team quests ported from Renown's side quests (`sidequest_*.inc`), run as team contracts by
the `titan-missions` plugin (`titan-missions/sidequest-*.sp`). One quest runs at a time on a
server. Each has a chat and HUD call-out, a marker, a time limit and a reward. A failed quest
only costs the reward: it never changes the round or the match. The random capture and escort
events of #670 are the same code (`titan_sidequests_random 1`).

## Kinds

| Kind | Goal | Won when | Failed when |
|---|---|---|---|
| `escort` | Walk the Civilian to the marker on the enemy side and keep it alive | it reaches the marker | it dies, or the clock runs out |
| `protect` | Keep 2 friendly Engineers (3 from 12 players) alive | the clock runs out with all standing | one dies |
| `defend` | Keep the enemy off the marked spot | the clock runs out with the spot above 0% | it drains to 0% (fast with enemies on it and nobody guarding, slowly while empty) |
| `destroy` | Kill N of the enemy team's most played class (4, scaled by players, 1 to 20) | N kills | the clock runs out |
| `capture` | Hold the marked zone alone for 25 seconds | 25 s held (paused while contested, slips back slowly while empty) | the clock runs out |
| `extract` | Get every living teammate into the extraction point at once (90 s clock) | all living humans of the team stand in it together | the clock runs out |
| `line` | Let no enemy over the marked line (60 s clock) | the clock runs out with fewer crossings than allowed | the allowed crossings are used up (3, 1 on MvM) |
| `crits` | Kill N enemies inside a 30 s crit window (3, one more for every enemy past the first, 1 to 20) | N kills inside the window | the window closes first |
| `noupgrades` | MvM only: win the next wave without buying at the upgrade station | the wave is won with no purchase | a defender buys an upgrade or a canteen charge, or the wave is lost |

- Extract (#1084): the point is a free nav spot about 1100 units from the team (of 10 candidates,
  the one whose nearest teammate is closest to that trip), like Renown's extraction. Only living
  humans count; dead teammates do not hold the quest up.
- Line (#1085): a line across the route from the enemy's side to the quest team's side (MvM:
  from the robots' spawn to the hatch), at the walkway's narrowest point between 30% and 75% of
  the way from the enemy, never in a spawn room or on an objective. It reaches to the walls (at
  most 640 units each way) and is drawn as two beams in the team's colour, white for a moment
  after a crossing. Every living enemy (bots and robots too, tanks on MvM) that walks over it
  from the enemy's side is one crossing; a teleport or respawn is not.

- Crit window (#1089): every living player of the quest team gets TF2's own boost for the
  window, again after a respawn inside it: the crit canteen glow (full crits) on MvM, the Buff
  Banner's mini-crits on PvP (`titan_sidequests_crits_cond`). Kills of any enemy (bots and
  robots too) by the team count. The boost is taken back at the window's end, on round end
  and on map change. It is left out of the default `titan_sidequests_kinds`: full or mini
  crits on one team tilt a PvP fight, so a server turns it on by listing `crits`.
- No upgrades round (#1090): MvM only, and it starts only between waves, before the next wave,
  so nobody is caught mid-purchase (on PvP `sm_sidequest noupgrades` answers "MvM only" and
  the server log has the skip). A purchase is a defender's credits going down after the
  `MVM_Upgrade` key values command; refunds and respecs give credits back and are fine, and
  credits picked up count as usual. It runs for one wave, not on a clock (the HUD shows
  `ONE WAVE`); `titan_sidequests_noupgrades_seconds` (30 minutes) is only the longest run. Every
  defender who played the wave is a contributor, and the reward is higher
  (`titan_sidequests_noupgrades_xp` 1000).

- The quest is given to one team (RED or BLU in turn; the defenders on MvM and other one-team
  modes). Progress is shared by that team.
- Spots come from the map's nav mesh through `include/titan/spots.inc`: never in a spawn room,
  never on the map's own objectives. A kind the map cannot host (no free spot, no route, no
  enemy players, no free slots for the NPCs) is skipped.
- The director never picks the same kind twice in a row.
- The Civilian and the Engineers are fake clients on the quest team, with a glow and extra
  health (escort: 300 + 75 a teammate, up to 1500; protect: 400 + 50 a teammate, up to 1200).
  They leave when the quest ends. The Civilian walks a nav mesh path (VScript
  `GetNavAreasFromBuildPath`) while a teammate is within 350 units, and only then.
- Escort uses the real Civilian model from the titan content pack
  (`models/player/civilian/civilian.mdl` and its skins in `materials/models/player/civilian_vip`).
  Players with the pack have it already; the others download it from FastDL when they join
  (21 files, about 12 MB compressed, once). Escort is skipped while
  `titan_sidequests_civilian_model` does not exist on the server: stock TF2 ships no Civilian
  player model, and an Engineer stand-in is not allowed.

## Contributors and reward

A player of the quest team contributes by being near the quest (escorting, guarding the
Engineers, standing in the zone or the extraction point, within 600 units of the line) or by a kill or assist on the quest's targets. On a win every
contributor still on the team gets the kind's base XP (`titan_sidequests_<kind>_xp`, else `titan_sidequests_xp`) (boosted like any other XP),
paid by the API (`sidequests.complete`, at most 2000, at most 4 paid side quests a player an
hour). Bots and the quest's own NPCs never count.

## Settings (`cfg/sourcemod/titan-missions.cfg`)

| Convar | Default | What |
|---|---|---|
| `titan_sidequests` | `1` | Side quests on this server (0 also blocks `sm_sidequest`). |
| `titan_sidequests_random` | `0` | 1: random draws during a match (#670). 0: only `sm_sidequest`. |
| `titan_sidequests_interval` | `600` | Seconds between two random draws (also the gap after a quest ends). |
| `titan_sidequests_chance` | `50` | Percent chance a draw starts a quest. |
| `titan_sidequests_min_players` | `2` | Humans on RED or BLU needed for a random quest. |
| `titan_sidequests_kinds` | all but `crits` | Kinds the random draws pick from (comma-separated). |
| `titan_sidequests_blocked` | fun modes | Mode names (a part of the name) and map prefixes (ending in `_`) where side quests never run. |
| `titan_sidequests_seconds` | `240` | The quest clock (30 to 1800). |
| `titan_sidequests_xp` | `500` | Base XP a contributor gets for a win (0 to 2000). |
| `titan_sidequests_<kind>_seconds` | `0` (`extract` 90, `line` 60, `crits` 30, `noupgrades` 1800) | A kind's own clock; 0 uses `titan_sidequests_seconds`. One for each kind. |
| `titan_sidequests_<kind>_xp` | `0` (`noupgrades` 1000) | A kind's own base XP; 0 uses `titan_sidequests_xp`. One for each kind. |
| `titan_sidequests_line_crossings` | `0` | Enemy crossings that fail hold the line; 0 means 3, and 1 on MvM. |
| `titan_sidequests_crits_cond` | `0` | The crit window's boost: 1 crits, 2 mini-crits, 0 crits on MvM and mini-crits on PvP. |
| `titan_sidequests_civilian_model` | `models/player/civilian/civilian.mdl` | The escorted Civilian's model; checked at each map start. |

A random draw also waits for: no team mission running, the round running (no waiting for
players, no setup time), and the map and mode not blocked. On MvM between waves a draw can only
start the no upgrades round.

## Command

`sm_sidequest <escort|protect|defend|destroy|capture|extract|line|crits|noupgrades|random|stop> [red|blue]` (root, `z`).
Starts that kind now for the named team (ignored on one-team modes), or a random kind the map
can host, or stops the running quest (no reward). Without arguments it prints the usage and the
running quest. It answers why a kind cannot start ("no free spot on this map", ...).

## What players see

- Chat at the start: `RED SIDE QUEST: <goal>. 4:00 on the clock. Follow the marker.` with a
  sound, to every player who has mission notices on.
- Center HUD line under the top bar: `RED SIDE QUEST: DEFEND THE SPOT  3:12` and the status
  (`Spot 84%, under attack`, `Civilian 820/1100 HP, 40% of the way`, `Engineers 2/2, lowest
  310/500 HP`, `Held 12/25 s`, `2/4 Heavies destroyed`, `3/5 at the extraction point`, `Line held, 0/3
  crossed`, `Crit window: 4/8 kills`, `No upgrades bought, wave 3 running`), for every player of
  both teams who shows mission progress.
- Boss bar (#1092): while the quest has something with health (the Civilian, the lowest
  Engineer, the defended spot), every player of both teams sees it on TF2's own boss health bar
  at the top of the screen (the map's `monster_resource`, or one made when the map has none,
  server side only). TF2 has one bar: while a Tank, MONOCULUS, Horsemann or Merasmus is alive,
  or a titan legend (#1082) shows its health there, the quest leaves the bar alone and keeps its
  text line. At 25% the quest team gets one chat warning with a sound. The bar goes away when
  the quest ends, on round end and on map change.
- Side panel block (for players with the stats panel on): `Side Quest (RED)`, the title, the
  clock and the status.
- Markers: TF2 annotations over the Civilian, each Engineer, the zone, the extraction point,
  the line and the targets, with their health or progress; a beam ring on the zone and the
  extraction point (red or blue, white while contested); the line as beams.
- Chat at the end: `RED SIDE QUEST complete! <styled name>, <styled name> and 3 more earn the
  reward.` or `RED SIDE QUEST failed: the Civilian went down. No reward this time.` Each paid
  player also gets a private `You earned 500 XP from the side quest.`

## API

- `sidequests.start` (progress, server-scoped): records the run in `game_side_quest_runs` for the
  website's contracts page.
- `sidequests.complete` (value, server-scoped): closes it; on `won` pays the contributors and
  sends the notice `sidequests.rewarded`.
- `GET /api/progression/sidequests` (public): the runs not ended yet, with the server name and
  its connect target. The contracts page (`/contracts`) shows them over the board with a Join
  link; nothing shows while no server runs one.

Contract: `packages/game-contract/src/domains/quests-law-sidequests.ts`
([reference](api/quests-law.md)). Server: `apps/server/src/services/game/quests-law/sidequests.ts`.

## MvM

The quest goes to the defenders (RED). Destroy counts robots of the most common robot class;
spots and routes avoid the robots' spawn and the bomb's path only as far as `spots.inc` does
(spawn rooms, objectives). The NPCs need free player slots next to the robots, so protect and
escort are skipped on a full server. Extract works as on PvP. Hold the line sits on the robots'
path to the hatch and fails on the first robot or tank over it (`titan_sidequests_line_crossings`).

## Adding a kind (batch 2, #941)

Batch 2 so far: `crits` (#1089, `sidequest-crits.sp`) and `noupgrades` (#1090,
`sidequest-noupgrades.sp`); their `case`s in `sidequest-kinds.sp` call into those files.

1. `sidequest-rules.sp`: a new `SQ_KIND_*` (before `SQ_KIND_COUNT`), its id and title.
2. `sidequest-kinds.sp`: a `case` in `Feasible`, `Setup`, `Tick`, `Markers` (and `OnDeath` if
   kills count).
3. The contract's `SIDEQUEST_KINDS`, `SIDE_QUEST_KINDS` and `SIDE_QUEST_NAMES` in
   `packages/contracts/src/sidequests.ts`, the model's `kind` enum and the docs (gen).
4. `sidequest-state.sp`: its `titan_sidequests_<kind>_seconds` and `_xp` convars (literal
   names, so the docs generator sees them).

## Open items

- **Civilian model** (decided 19 Dec 2026, #865): the titan content pack's Civilian, offered
  as a download with its skins. A server without the model file skips escort.
- The fake clients' movement (`OnPlayerRunCmd`) and the NPCs on MvM are untested on a live
  server.
