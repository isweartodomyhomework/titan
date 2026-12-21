#!/usr/bin/env python3
"""Machine Attacks talk scenes (titantf/titan#715): sort every delayed map output into talk and gameplay,
shorten only the waits between story lines, and write the edits for the titan-matalk plugin.

  matalk.py <dump.json> <map> <translation.cfg> <popfile> <outdir>

<dump.json> comes from bspio.py. Writes <outdir>/<map>.cfg (plugin edits), <outdir>/<map>.json (report).

Rules (the issue's plan):
- A talk line is a Display of a game_text. These maps have no voice lines: their only vo/ sounds are screams.
- In one output list (one entity, one output), the lines are anchors. The wait after a line shrinks to the
  time needed to read it (fade in + reading time + a pause), never below the last non-talk output that sits
  between that line and the next one (so the order of everything in the list stays the same), never longer
  than it was.
- Everything after a line keeps its distance to that line, so robots, doors and bosses that waited for the
  talk come sooner by exactly the time the talk got shorter. Nothing before the first line moves.
- A relay that starts with a line counts as a line of its caller, but the wait after it stays (its own list
  is shortened on its own).
- game_text: fade in and fade out drop to 0.5 s; the hold time drops to the new gap, but never below the
  reading time. Scan-out texts (effect 2) keep their fades. The last line of a list keeps its time on screen.
"""
import json, os, re, sys, collections

CPS, READ_BASE, READ_MIN, PAD, FADE, EPS, AUX_WINDOW = 14.0, 0.8, 2.5, 0.3, 0.5, 0.1, 1.0
TALK = ("game_text", "game_text_tf")
RELAYS = ("logic_relay", "logic_case", "logic_branch", "logic_compare", "math_counter", "logic_timer",
          "func_instance_io_proxy", "logic_auto", "logic_multicompare", "trigger_multiple", "trigger_once")
COSMETIC = ("music", "sound", "effects")
MUSIC = re.compile(r"^(ui/gamestartup|ui/holiday/|music/|ma_music|#?music)", re.I)


def parse_output(v):
    sep = "\x1b" if "\x1b" in v else ","
    p = v.split(sep)
    if len(p) < 5:
        return None
    try:
        delay = float(p[-2]); times = int(float(p[-1]))
    except ValueError:
        return None
    return {"target": p[0], "input": p[1], "param": sep.join(p[2:-2]), "delay": delay, "times": times, "sep": sep}


def kv_file(path):
    """Flat "key" "value" pairs of a KeyValues file (translations)."""
    if not path or not os.path.exists(path):
        return {}
    text = open(path, encoding="utf-8", errors="replace").read()
    return {m.group(1): m.group(2) for m in re.finditer(r'"([^"]*)"\s+"([^"]*)"', text)}


def popfile(path):
    """Wave list: per wave its StartWaveOutput / InitWaveOutput / DoneOutput targets and spawn waits."""
    waves = []
    if not path or not os.path.exists(path):
        return waves
    toks = re.findall(r'"[^"]*"|[{}]|[^\s{}"]+', re.sub(r"//[^\n]*", "", open(path, errors="replace").read()))
    toks = [t.strip('"') for t in toks]
    stack, i, wave = [], 0, None
    pending = None
    while i < len(toks):
        t = toks[i]
        if t == "{":
            stack.append(pending or "?"); pending = None
            if stack[-1].lower() == "wave" and len(stack) == 2:
                wave = {"start": [], "init": [], "done": [], "waits": []}; waves.append(wave)
        elif t == "}":
            if stack:
                stack.pop()
        else:
            nxt = toks[i + 1] if i + 1 < len(toks) else ""
            if nxt == "{":
                pending = t
            else:
                k = t.lower()
                if wave is not None and len(stack) >= 2:
                    if k == "target" and len(stack) == 3 and stack[1].lower() == "wave":
                        name = stack[2].lower()
                        key = {"startwaveoutput": "start", "initwaveoutput": "init", "doneoutput": "done"}.get(name)
                        if key:
                            wave[key].append(nxt)
                    if k == "waitbeforestarting":
                        try:
                            wave["waits"].append(float(nxt))
                        except ValueError:
                            pass
                i += 1
        i += 1
    return waves


class Map:
    def __init__(self, dump, translation):
        self.ents = [dict(e) for e in dump["entities"]]
        self.raw = dump["entities"]
        self.names = collections.defaultdict(list)
        for i, e in enumerate(self.ents):
            n = e.get("targetname", "").lower()
            if n:
                self.names[n].append(i)
        self.tr = translation

    def resolve(self, target, me):
        t = target.lower()
        if t == "!self":
            return [me]
        if t.startswith("!"):
            return []
        if t.endswith("*"):
            return [i for n, ids in self.names.items() if n.startswith(t[:-1]) for i in ids]
        if t in self.names:
            return self.names[t]
        return [i for i, e in enumerate(self.ents) if e.get("classname", "").lower() == t]

    def cls(self, i):
        return self.ents[i].get("classname", "").lower()

    def outputs(self, i):
        out = collections.defaultdict(list)
        for k, v in self.raw[i]:
            if k.lower().startswith(("on", "out")):
                o = parse_output(v)
                if o:
                    o["key"], o["value"] = k, v
                    out[k].append(o)
        return out

    def text(self, i):
        e = self.ents[i]
        key = f'{e.get("targetname", "")}_{e.get("hammerid", "")}'
        return self.tr.get(key) or e.get("message", "")

    def category(self, o, me):
        """What a non-talk output touches."""
        tg = self.resolve(o["target"], me)
        inp, name = o["input"].lower(), o["target"].lower()
        classes = {self.cls(i) for i in tg}
        param = o["param"].lower()
        if "bot" in inp or classes & {"info_player_teamspawn", "point_populator_interface", "func_respawnroom",
                                      "func_respawnroomvisualizer", "bot_generator", "func_tfbot_hint",
                                      "tf_point_nav_interface", "bot_hint_sentrygun", "bot_hint_teleporter_exit",
                                      "func_nav_prerequisite", "bot_controller", "func_nav_avoid"} or "spawnbot" in name:
            return "robots"
        if classes & {"tank_boss", "headless_hatman", "eyeball_boss", "merasmus", "tf_zombie", "monster_resource",
                      "base_boss", "tf_base_boss"} or "boss" in name or "tank" in name:
            return "bosses"
        if classes & {"team_control_point", "team_control_point_master", "trigger_capture_area", "item_teamflag",
                      "func_capturezone", "team_round_timer", "game_round_win", "tf_gamerules", "point_servercommand",
                      "func_upgradestation", "tf_logic_mann_vs_machine", "func_flagdetectionzone",
                      "tf_logic_training_mode", "game_end", "point_changelevel"} or "changelevel" in param:
            return "objectives"
        if classes & {"func_door", "func_door_rotating", "prop_door_rotating", "func_movelinear", "func_brush",
                      "func_wall_toggle", "func_tracktrain", "func_rotating", "func_breakable", "func_forcefield",
                      "trigger_teleport", "func_physbox", "momentary_rot_button", "func_button", "trigger_push",
                      "func_tanktrain", "path_track", "func_areaportal", "func_areaportalwindow"} \
                or "door" in name or "gate" in name or "tele" in name:
            return "doors"
        if classes == {"prop_dynamic"} or classes == {"prop_dynamic_override"}:
            return "doors"
        if classes & {"ambient_generic"}:
            msgs = {self.ents[i].get("message", "") for i in tg}
            return "music" if any(MUSIC.match(m) for m in msgs) else "sound"
        if classes & {"point_clientcommand"}:
            return "music" if "play" in param and ("music" in param or "gamestartup" in param) else "sound"
        if classes and all(c.startswith(("env_", "info_particle", "light", "point_spotlight", "func_illusionary",
                                          "env_sprite", "point_worldtext", "func_dustcloud", "func_smokevolume",
                                          "color_correction")) for c in classes):
            return "effects"
        if classes and all(c in RELAYS or c.startswith(("logic_", "math_", "filter_")) for c in classes):
            return "logic"
        if classes & {"trigger_hurt", "point_hurt", "env_explosion"}:
            return "damage"
        if not tg:
            return "players" if name.startswith("!") or name == "player" else "missing"
        return "other"


def read_time(chars):
    return max(READ_MIN, READ_BASE + chars / CPS)


def analyse(m, waves):
    # Pass 1: which lists hold lines, and which relays start with a line.
    lists = {}
    for i in range(len(m.ents)):
        for key, outs in m.outputs(i).items():
            lists[(i, key)] = outs

    def is_talk(o, me):
        tg = m.resolve(o["target"], me)
        return bool(tg) and all(m.cls(t) in TALK for t in tg)

    def starts_with_line(i):
        for key in ("OnTrigger", "OnUser1", "OnUser2", "OnUser3", "OnUser4"):
            outs = [o for (j, k), v in lists.items() if j == i and k.lower() == key.lower() for o in v]
            if outs:
                first = min(o["delay"] for o in outs)
                if first <= 0.5 and any(o["delay"] == first and o["input"].lower() == "display" and is_talk(o, i) for o in outs):
                    return True
        return False

    relay_line = {i for i in range(len(m.ents)) if m.cls(i) in RELAYS and starts_with_line(i)}

    scenes, edits, text_gaps = [], [], collections.defaultdict(list)
    delayed = collections.Counter()
    for (i, key), outs in lists.items():
        lines = collections.defaultdict(list)      # time -> line entities shown then
        chain = set()
        for o in outs:
            if is_talk(o, i):
                if o["input"].lower() == "display":
                    lines[o["delay"]].extend(m.resolve(o["target"], i))
            elif o["input"].lower() in ("trigger", "fireuser1", "fireuser2", "fireuser3", "fireuser4") and \
                    any(t in relay_line for t in m.resolve(o["target"], i)):
                chain.add(o["delay"])
        for o in outs:
            if o["delay"] > 0:
                delayed["talk" if is_talk(o, i) else m.category(o, i)] += 1
        anchors = sorted(set(lines) | chain)
        if len(anchors) < 2 or not lines:
            continue

        def need(t):
            if t not in lines:          # a relay that starts with its own line: its wait stays
                return float("inf")
            ids = lines[t]
            chars = sum(len(m.text(x)) for x in ids)
            scan = max((float(m.ents[x].get("fadein") or 0) * len(m.text(x)) for x in ids
                        if m.ents[x].get("effect") == "2"), default=0.0)
            fin = max((min(float(m.ents[x].get("fadein") or 0), FADE) for x in ids if m.ents[x].get("effect") != "2"), default=0.0)
            return fin + scan + read_time(chars) + PAD

        def aux_anchor(o):
            """Talk outputs that are not a Display (AddOutput, Kill) stick to the next line within a second."""
            for a in anchors:
                if 0 <= a - o["delay"] <= AUX_WINDOW and a in lines:
                    return a
            return None

        # Gameplay inside a wait, or a gameplay window (the same target used at two times, such as a
        # hurt trigger on at 26 s and off at 90 s) over it, ties that wait to gameplay: it stays.
        cat = {id(o): ("talk" if is_talk(o, i) else
                       "talk" if o["delay"] in chain and o["input"].lower() in ("trigger", "fireuser1", "fireuser2", "fireuser3", "fireuser4")
                       and any(t in relay_line for t in m.resolve(o["target"], i)) else m.category(o, i)) for o in outs}
        times = collections.defaultdict(set)
        for o in outs:
            if cat[id(o)] not in COSMETIC + ("talk",):
                times[o["target"].lower()].add(o["delay"])
        windows = [(min(t), max(t)) for t in times.values() if len(t) > 1]
        new, gaps = {anchors[0]: anchors[0]}, []
        for k in range(1, len(anchors)):
            a0, a1 = anchors[k - 1], anchors[k]
            inside = [o for o in outs if a0 < o["delay"] < a1 and not (is_talk(o, i) and aux_anchor(o) is not None)]
            tied = sorted({cat[id(o)] for o in inside if cat[id(o)] not in COSMETIC + ("talk",)}
                          | ({"window"} if any(w0 <= a0 and a1 <= w1 for w0, w1 in windows) else set()))
            floor = max(o["delay"] - a0 for o in inside) + EPS if inside else 0.0
            ng = a1 - a0 if tied else min(a1 - a0, max(need(a0), floor))
            new[a1] = new[a0] + ng
            gaps.append({"from": a0, "to": a1, "new": round(ng, 2), "tied": tied})

        def remap(o):
            t = o["delay"]
            if is_talk(o, i) and o["input"].lower() != "display":
                a = aux_anchor(o)
                if a is not None:
                    return new[a] - (a - t)
            if t < anchors[0]:
                return t
            base = max(a for a in anchors if a <= t)
            return new[base] + (t - base)

        saved = round((anchors[-1] - new[anchors[-1]]), 2)
        e = m.ents[i]
        if saved < 0.5:
            scenes.append({"entity": e.get("targetname") or e.get("classname"), "id": e.get("hammerid", ""), "output": key,
                           "lines": sum(len(v) for v in lines.values()), "old_span": round(anchors[-1] - anchors[0], 2),
                           "new_span": round(anchors[-1] - anchors[0], 2), "saved": 0.0, "moved_sooner": {}, "i": i,
                           "gaps": gaps, "remap": {}})
            continue
        moved = collections.Counter()
        for o in outs:
            nd = round(remap(o), 2)
            if abs(nd - o["delay"]) >= 0.01:
                if not is_talk(o, i):
                    moved[m.category(o, i)] += 1
                edits.append({"id": e.get("hammerid", ""), "class": e.get("classname", ""), "name": e.get("targetname", ""),
                              "key": key, "old": o["value"].replace("\x1b", ","), "delay": f"{nd:g}"})
        for k, a in enumerate(anchors):
            for x in lines.get(a, []):
                gap = new[anchors[k + 1]] - new[a] if k + 1 < len(anchors) else None
                text_gaps[x].append(gap)
        scenes.append({"entity": e.get("targetname") or e.get("classname"), "id": e.get("hammerid", ""), "output": key,
                       "lines": sum(len(v) for v in lines.values()), "old_span": round(anchors[-1] - anchors[0], 2),
                       "new_span": round(new[anchors[-1]] - anchors[0], 2), "saved": saved,
                       "moved_sooner": dict(moved), "i": i, "gaps": gaps,
                       "remap": {str(a): round(new[a], 2) for a in anchors}})

    # game_text timing: shorter fades, hold time down to the new gap, never below the reading time.
    for x, gaps in text_gaps.items():
        e = m.ents[x]
        if e.get("effect") == "2" or "fadein" not in e:
            continue
        fi, ho, fo = (float(e.get(k) or 0) for k in ("fadein", "holdtime", "fadeout"))
        nfi, nfo = min(fi, FADE), min(fo, FADE)
        total = fi + ho + fo
        nho = total - nfi - nfo
        if all(g is not None for g in gaps):
            nho = min(nho, min(gaps) - nfi - nfo)
        nho = round(max(nho, min(ho, read_time(len(m.text(x))))), 2)
        for k, old, nv in (("fadein", e.get("fadein"), nfi), ("fadeout", e.get("fadeout"), nfo), ("holdtime", e.get("holdtime"), nho)):
            if old is not None and abs(float(old) - nv) >= 0.01:
                edits.append({"id": e.get("hammerid", ""), "class": e.get("classname", ""), "name": e.get("targetname", ""),
                              "key": k, "old": old, "new": f"{nv:g}"})

    # Per wave: how much sooner the wave start and end scenes finish, following relays.
    by_i = {s["i"]: s for s in scenes}

    def chain_saving(name, seen):
        total = 0.0
        for t in m.resolve(name, -1):
            if t in seen:
                continue
            seen.add(t)
            s = by_i.get(t)
            if s:
                total += s["saved"]
            for (j, key), outs in lists.items():
                if j == t:
                    for o in outs:
                        if o["input"].lower() in ("trigger", "fireuser1", "fireuser2", "fireuser3", "fireuser4"):
                            total += chain_saving(o["target"], seen)
        return total

    wave_rows = []
    for n, w in enumerate(waves, 1):
        seen = set()
        start = sum(chain_saving(t, seen) for t in w["start"] + w["init"])
        done = sum(chain_saving(t, seen) for t in w["done"])
        wave_rows.append({"wave": n, "start_saved": round(start, 1), "end_saved": round(done, 1),
                          "first_spawn_wait": min(w["waits"]) if w["waits"] else None,
                          "long_spawn_waits": sorted({x for x in w["waits"] if x >= 20})})
    for s in scenes:
        del s["i"]
    return scenes, edits, wave_rows, delayed


def write_cfg(path, mapname, edits, what="shorter waits between story lines", by="matalk.py"):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(f'// {mapname}: {what} (titantf/titan#715). Generated by\n'
                f'// game/tests/missions/ma-talk/{by} from the map file; titan-matalk applies an edit only\n'
                f'// when the map still has the old value. "delay" replaces an output\'s delay, "new" a key\'s value.\n')
        f.write('"ma_talk"\n{\n')
        # One edit per line, so a map with 300 edits stays a short file.
        for n, e in enumerate(edits):
            pairs = " ".join(f'"{k}" "{e[k]}"' for k in ("id", "class", "name", "key", "old", "delay", "new") if k in e)
            f.write(f'\t"{n}" {{ {pairs} }}\n')
        f.write("}\n")


if __name__ == "__main__":
    dump, mapname, trpath, poppath, outdir = sys.argv[1:6]
    m = Map(json.load(open(dump)), kv_file(trpath))
    scenes, edits, waves, delayed = analyse(m, popfile(poppath))
    bad = [e for e in edits if '"' in e["old"] or "\\" in e["old"]]
    edits = [e for e in edits if e not in bad]
    os.makedirs(outdir, exist_ok=True)
    write_cfg(os.path.join(outdir, mapname + ".cfg"), mapname, edits)
    report = {"map": mapname, "saved": round(sum(s["saved"] for s in scenes), 1), "scenes": scenes, "waves": waves,
              "delayed_outputs": dict(delayed), "edits": len(edits), "skipped_edits": len(bad)}
    json.dump(report, open(os.path.join(outdir, mapname + ".json"), "w"), indent=1)
    print(json.dumps({k: report[k] for k in ("map", "saved", "edits", "delayed_outputs", "waves")}))
