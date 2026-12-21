# Side quests (#865, #670, #1084, #1085, #1086, #1087, #1088, #1089, #1090, #1091, #1092, #1094, #1180, #1182, #1183, #1185, #1187)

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
| `giant` | MvM only: kill the marked giant robot before it reaches the hatch (#1086) | it dies | it gets within 600 units of the bomb hatch, leaves the game, or the clock runs out (120 s) |
| `money` | MvM only: pick up every credit pack the robots drop (#1087) | the clock (90 s) or the wave ends with no pack lost and at least 3 dropped | a pack expires on the ground, or fewer than 3 dropped |
| `buster` | MvM only: kill the Sentry Buster before it detonates (#1088) | a defender deals its killing hit | it detonates, leaves the game, or the clock runs out (45 s) |
| `defuse` | Stand in the bomb's zone to fill the defuse bar (#1180; MvM: only during a wave, the bomb lies by a robot) | the bar is full (15 s alone, 1 s more for every human past four, at most 25 s; 1.5x with two, 2x with three or more) | the clock runs out (60 s) and the bomb goes off (no damage) |
| `tank` | MvM only: destroy the small rogue Tank before it drives its route to the supply cache (#1182) | its health hits 0 | it reaches the cache, or the clock runs out (90 s) |
| `sniper` | MvM only: kill the elite robot Sniper held in a nest over the hatch (#1183) | a defender kills it | the clock runs out (60 s), it dies another way, or it leaves the game |
| `supply` | Carry the briefcase to the drop zone (#1185; never on CTF maps; MvM: only during a wave) | a quest team player carries it into the drop zone | it lies on the ground 20 s after a drop, or the clock runs out (90 s) |
| `laststand` | Keep the marked teammate alive (#1187) | the clock runs out (60 s), or on MvM the wave is won, with them alive | they die, or no teammate is left to mark |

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
  so nobody is caught mid-purchase (on PvP `sm_forcecontract noupgrades` answers "MvM only" and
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

- Defuse (#1180): TF2's MvM bomb prop on a free nav spot with the zone ring, a `Bomb: 40%
  defused` marker and a beep that speeds up in the last 10 s; its fuse (the clock left) is on
  the boss bar. Any enemy in the zone pauses the bar, an empty zone lets it slip back at half
  speed. On PvP the enemy team is told in chat to guard it.
- Rogue Tank (#1182): a small stock Tank model (a prop, not a wave Tank: no bomb, no credits, no
  Tank stats, the wave goes on) waits 3 s, then drives a 1200+ unit nav route to a marked
  supply cache, arriving after about 75% of the clock and shoving players out of its way. Its
  health (4000, 1500 more for every defender past the first, at most 12000) is on the boss bar;
  only the quest team's damage counts. Players who damage it, or kill a robot within 600 units
  of it, are contributors.
- Sniper nest (#1183): a living robot Sniper (not a giant, not the bomb carrier) is moved to a
  high nav spot with a clear view of the hatch and held there (it still aims and shoots). It
  gets 1200 HP plus 150 for every defender (at most 3000), an outline, a marker and the boss
  bar; with no robot Sniper alive the quest waits up to 30 s for the next one. Its own health
  and movement come back when the quest ends. Defenders who damage it, kill it or assist are
  contributors.
- Supply run (#1185): TF2's intel briefcase in the team's colour, outlined, lies on a free nav
  spot on the quest team's side; the drop zone ring is at least 1200 units away (white while the
  case is down). A living teammate takes it by walking over it and wears it on their back; the
  carrier gets TF2's outline and a `Supply carrier` marker every player sees (on MvM the robots
  are pointed at them every 2 s). Death, leaving or a team change drops it; nobody picking it up
  within 20 s fails the quest. Boss bar: the carrier's health, the ground timer while dropped,
  else the clock. Carriers, teammates within 600 units and kills near the case contribute. A map
  with an `item_teamflag` (CTF, SD, PD) or a `ctf_` name never gets it.
- Last stand (#1187): one living, active (moved in the last 30 s) teammate outside the spawn
  room is marked with a glow, a marker and a center message; a new one is picked if they leave
  or change team. Teammates within 600 units count as contributors, and their health is on the
  boss bar.

## Contributors and reward

A player of the quest team contributes by being near the quest (escorting, guarding the
Engineers, standing in the zone or the extraction point, within 600 units of the line) or by a kill or assist on the quest's targets. On a win every
contributor still on the team gets the kind's base XP (`titan_sidequests_<kind>_xp`, else `titan_sidequests_xp`) (boosted like any other XP),
paid by the API (`sidequests.complete`, at most 2000, at most 4 paid side quests a player an
hour). Bots and the quest's own NPCs never count.

## Settings (`cfg/sourcemod/titan-missions.cfg`)

| Convar | Default | What |
|---|---|---|
| `titan_sidequests` | `1` | Side quests on this server (0 also blocks `sm_forcecontract`). |
| `titan_sidequests_random` | `1` | 1: random draws during a match (#670). 0: only `sm_forcecontract`. |
| `titan_sidequests_interval` | `600` | Seconds between two random draws (also the gap after a quest ends). |
| `titan_sidequests_chance` | `50` | Percent chance a draw starts a quest. |
| `titan_sidequests_min_players` | `2` | Humans on RED or BLU needed for a random quest. |
| `titan_sidequests_kinds` | all but `crits` | Kinds the random draws pick from (comma-separated). The MvM kinds never start off MvM. |
| `titan_sidequests_blocked` | fun modes | Mode names (a part of the name) and map prefixes (ending in `_`) where side quests never run. |
| `titan_sidequests_seconds` | `240` | The quest clock (30 to 1800). |
| `titan_sidequests_xp` | `500` | Base XP a contributor gets for a win (0 to 2000). |
| `titan_sidequests_<kind>_seconds` | `0` (`extract` 90, `line` 60, `crits` 30, `noupgrades` 1800, `giant` 120, `money` 90, `buster` 45, `defuse` 60, `tank` 90, `sniper` 60, `supply` 90, `laststand` 60) | A kind's own clock; 0 uses `titan_sidequests_seconds`. One for each kind. |
| `titan_sidequests_<kind>_xp` | `0` (`noupgrades` 1000) | A kind's own base XP; 0 uses `titan_sidequests_xp`. One for each kind. |
| `titan_sidequests_line_crossings` | `0` | Enemy crossings that fail hold the line; 0 means 3, and 1 on MvM. |
| `titan_sidequests_crits_cond` | `0` | The crit window's boost: 1 crits, 2 mini-crits, 0 crits on MvM and mini-crits on PvP. |
| `titan_sidequests_npc_damage_cap` | `12` | Most damage the Civilian or an Engineer takes in one second, in percent of its max health (at least 20 HP); 0 turns the cap off (#1091). |
| `titan_sidequests_markers` | `1` | Annotations and the zone ring (0 hides them). |
| `titan_sidequests_last_robots` | `3` | MvM: mark the last N robots of a wave (0 off, up to 8, #1094). |
| `titan_sidequests_civilian_model` | `models/player/civilian/civilian.mdl` | The escorted Civilian's model; checked at each map start. |

A random draw also waits for: no team mission running, the round running (no waiting for
players, no setup time), and the map and mode not blocked. On MvM between waves a draw can only
start the no upgrades round.

## Command

`sm_forcecontract <escort|protect|defend|destroy|capture|extract|line|crits|noupgrades|giant|money|buster|defuse|tank|sniper|supply|laststand|random|stop> [red|blue]` (staff, `b`; #1251).
`sm_sidequest` is its old name and takes the same arguments. Players see every side quest as a
team contract. A forced start and a stop are written to the SourceMod admin log (`LogAction`); a win
logs `Team contract <id> won, paying <xp> XP each ...` and each reward the API grants logs
`Team contract reward paid: <player> got <xp> XP`.
Starts that kind now for the named team (ignored on one-team modes), or a random kind the map
can host, or stops the running quest (no reward). Without arguments it prints the usage and the
running quest. It answers why a kind cannot start ("no free spot on this map", "MvM only: ...",
...), and the server log records it.

`sm_forcecontract goto [player]` is a staff test helper: it moves you (or the named living players)
onto a ring around the running quest's spot (the zone, the Civilian or first Engineer, or the
marked giant or Sentry Buster, the bomb, the Tank's cache, the supply drop zone). It does nothing for
`destroy`, `money`, `crits` and `noupgrades`. It is logged, and it is how the live proof runs
reach a zone fast.

## What players see

- Chat at the start: `RED SIDE QUEST: <goal>. 4:00 on the clock. Follow the marker.` with a
  sound, to every player who has mission notices on.
- Center HUD line under the top bar: `RED SIDE QUEST: DEFEND THE SPOT  3:12` and the status
  (`Spot 84%, under attack`, `Civilian 820/1100 HP, 40% of the way`, `Engineers 2/2, lowest
  310/500 HP`, `Held 12/25 s`, `2/4 Heavies destroyed`, `3/5 at the extraction point`, `Line held, 0/3
  crossed`, `Crit window: 4/8 kills`, `No upgrades bought, wave 3 running`), for every player of
  both teams who shows mission progress.
- Boss bar (#1092): while the quest has something with health (the Civilian, the lowest
  Engineer, the defended spot, the marked giant or Sentry Buster), every player of both teams sees it on TF2's own boss health bar
  at the top of the screen (the map's `monster_resource`, or one made when the map has none,
  server side only). TF2 has one bar: while a Tank, MONOCULUS, Horsemann or Merasmus is alive,
  or a titan legend (#1082) shows its health there, the quest leaves the bar alone and keeps its
  text line. At 25% the quest team gets one chat warning with a sound. The bar goes away when
  the quest ends, on round end and on map change.
- Side panel block (for players with the stats panel on): `Side Quest (RED)`, the title, the
  clock and the status.
- Markers: TF2 annotations over the Civilian, each Engineer, the zone, the extraction point,
  the line, the targets and (no upgrades round) the upgrade stations, with their health or
  progress; a beam ring on the zone and the
  extraction point (red or blue, white while contested); the line as beams.
  Annotations go only to players with mission progress on (the default), and none show while
  `titan_sidequests_markers` is 0.
- The Civilian and the Engineers spawn with 8 seconds of Uber and take at most
  `titan_sidequests_npc_damage_cap` percent of their health a second (#1091), so one crit
  rocket cannot end the quest at once.
- MvM (#1094): the last robots of a wave get a marker with their distance, every 2 seconds.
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

The MvM kinds `giant`, `money` and `buster` (#1086, #1087, #1088) use only TF2's own robots,
credit packs and events; off MvM they answer "MvM only" and the draws leave them out.

- `giant`: the marked robot is the giant (`m_bIsMiniBoss`, not a Sentry Buster) with the most
  health that is still more than 900 units from the hatch. With no giant alive `sm_forcecontract
  giant` (or a draw) waits up to 30 s and starts on the next giant that spawns. The HUD shows
  its health and how far it got to the hatch; its health is on the boss bar.
- `money`: counts the credit packs (`item_currencypack_*`) robots drop while it runs. A pack
  that disappears without a pickup (`mvm_pickup_currency`) is lost, except red packs (already
  paid out) and the packs TF2 collects when the wave ends. Markers float over packs on the
  ground.
- `buster`: the marked robot is the Sentry Buster (its stock `bot_sentry_buster` model). A
  defender's killing hit wins even though TF2 still blows a killed Buster up; a detonation of
  its own (`mvm_sentrybuster_detonate`, or its own death) fails.

How they start with `titan_sidequests_random 1` (same checks as a draw: the interval passed,
the kind on `titan_sidequests_kinds`, not the last kind, the chance):

- a Sentry Buster spawns while a defender's sentry stands: `buster`;
- a giant robot spawns during a wave: `giant`;
- the normal draws can pick `giant` and `money` during a wave (between waves only `noupgrades`).

## Adding a kind (batch 2, #941)

Batch 2 so far: `crits` (#1089, `sidequest-crits.sp`), `noupgrades` (#1090,
`sidequest-noupgrades.sp`) and `giant`, `money`, `buster` (#1086 to #1088, `sidequest-mvm.sp`
and `sidequest-mvm-credits.sp`); their `case`s in `sidequest-kinds.sp` and
`sidequest-kinds-tick.sp` call into those files.

Renown side objectives batch 2 (renown#281): `defuse` (#1180), `tank` (#1182), `sniper` (#1183),
`supply` (#1185) and `laststand` (#1187), ids 24 to 28 (12 to 23 are kept for the medic, nest
and PvP kinds of #941 and #1186; their ids stay empty until those land). Each lives in its own
`sidequest-<kind>.sp` with its pure rules in `sidequest-<kind>-rules.sp` and a test in
`tests/test-titan-missions-sq-<kind>.sp`. Each file has the same entry points
(`SideQuest<Kind>_Init`, `_OnMapStart`, `_CanStart`, `_Setup`, `_Tick`, `_Markers`, `_OnDeath`,
`_BarHealth`, `_End`), which `SideQuestKinds_Init`, `_OnMapStart` and `_End` in
`sidequest-kinds.sp` fan out to.

1. `sidequest-rules.sp`: a new `SQ_KIND_*` (before `SQ_KIND_COUNT`), its id and title.
2. `sidequest-kinds.sp`: a `case` in `Feasible` and `Setup`; `sidequest-kinds-tick.sp`: one in
   `Tick`, `Markers` (and `OnDeath` if kills count); and literal
   `titan_sidequests_<kind>_seconds` and `_xp` convars in `sidequest-state.sp` (the docs
   generator needs literal names).
3. The contract's `SIDEQUEST_KINDS`, `SIDE_QUEST_KINDS` and `SIDE_QUEST_NAMES` in
   `packages/contracts/src/sidequests.ts`, the model's `kind` enum and the docs (gen).

## Open items

- **Civilian model** (decided 19 Dec 2026, #865): the titan content pack's Civilian, offered
  as a download with its skins. A server without the model file skips escort.
- The fake clients' movement (`OnPlayerRunCmd`) and the NPCs on MvM are untested on a live
  server.
- `giant`, `money` and `buster` are untested on a live server: the order of the Sentry
  Buster's detonate and kill events, whether a pack goes away in the same tick as its pickup,
  whether TF2 collects packs at a wave's end, and `teamplay_round_win` on a lost wave.
- `defuse`, `tank`, `sniper`, `supply` and `laststand` (#1180 to #1187) are untested on a live
  server: the Tank prop's damage (flames, crits) and tracks, holding the nest Sniper and its
  health bonus, the carried briefcase's attachment and the robots' `DelayedThreatNotice`.
