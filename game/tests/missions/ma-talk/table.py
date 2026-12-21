#!/usr/bin/env python3
"""Markdown table of matalk.py reports (titantf/titan#715). table.py <outdir> <rotation.txt>"""
import json, os, re, sys, collections
out, rot = sys.argv[1], sys.argv[2]
maps = [l.split()[0] for l in open(rot) if l.startswith("mvm_ma_")]
GAME = ("robots", "doors", "bosses", "objectives")
rows, tot = [], collections.Counter()
print("| Map | Talk scenes | Lines | Waits: talk only | Waits: tied to gameplay (why) | Delayed outputs: talk / robots / doors / bosses / objectives / other | Time saved | Wave 1 start sooner by |")
print("|---|---|---|---|---|---|---|---|")
for m in maps:
    if not os.path.exists(os.path.join(out, m + ".json")):  # a run for some maps only
        continue
    r = json.load(open(os.path.join(out, m + ".json")))
    sc = [s for s in r["scenes"]]
    gaps = [g for s in sc for g in s["gaps"]]
    free = [g for g in gaps if not g["tied"]]
    tied = [g for g in gaps if g["tied"]]
    why = collections.Counter(t for g in tied for t in g["tied"])
    d = r["delayed_outputs"]
    other = sum(v for k, v in d.items() if k not in GAME + ("talk",))
    w1 = r["waves"][0]["start_saved"] if r["waves"] else 0
    old_free = sum(g["to"] - g["from"] for g in free); new_free = sum(g["new"] for g in free)
    print(f"| {m} | {len(sc)} | {sum(s['lines'] for s in sc)} | {len(free)} ({old_free:.0f} s to {new_free:.0f} s) | "
          f"{len(tied)} ({', '.join(f'{k} {v}' for k, v in why.most_common())}) | "
          f"{d.get('talk',0)} / {d.get('robots',0)} / {d.get('doors',0)} / {d.get('bosses',0)} / {d.get('objectives',0)} / {other} | "
          f"{r['saved']:.0f} s | {w1:.0f} s |")
    tot["saved"] += r["saved"]; tot["scenes"] += len(sc); tot["lines"] += sum(s['lines'] for s in sc)
    tot["free"] += len(free); tot["tied"] += len(tied); tot["w1"] += w1
print(f"| **All 21** | {tot['scenes']} | {tot['lines']} | {tot['free']} | {tot['tied']} | | **{tot['saved']/60:.0f} min** | |")
