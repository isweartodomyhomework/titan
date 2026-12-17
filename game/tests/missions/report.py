#!/usr/bin/env python3
"""Follows a mission test run and writes its results (titantf/titan#708). Needs RESULTS = <container URL>?<read SAS>.

  report.py wait <run> <minutes>   returns when the run has ended, or after <minutes>
  report.py write <run> <folder>   comment.md (for the issue), table.md, results.csv and logs/
"""
import collections
import csv
import datetime
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

URL, SAS = os.environ["RESULTS"].split("?", 1)
LIMIT = 60000  # a GitHub comment holds 65,536 characters


def get(path, query=""):
    for wait in (2, 10, 30, 60, None):
        try:
            with urllib.request.urlopen(urllib.request.Request(f"{URL}{path}?{query}{SAS}", headers={"x-ms-version": "2021-12-02"}), timeout=60) as r:
                return r.read()
        except Exception as e:
            if wait is None:
                sys.exit(f"cannot read the results: {type(e).__name__} {getattr(e, 'code', '')}")  # never the address: it holds the token
            time.sleep(wait)


def names(run):
    out, marker = [], ""
    while True:
        x = ET.fromstring(get("", f"restype=container&comp=list&prefix={urllib.parse.quote(run)}/&marker={urllib.parse.quote(marker)}&").decode("utf-8-sig"))
        out += [b.findtext("Name").split("/", 1)[1] for b in x.iter("Blob")]
        marker = x.findtext("NextMarker") or ""
        if not marker:
            return out


def blob(run, name):
    return get("/" + urllib.parse.quote(f"{run}/{name}"))


def state(run):
    info = json.loads(blob(run, "run.json"))
    have = names(run)
    over = sum(x.endswith(".done") for x in have) >= info["machines"]
    late = datetime.datetime.now(datetime.timezone.utc) > datetime.datetime.fromisoformat(info["end"].replace("Z", "+00:00"))
    return info, have, over or late


def wait(run, minutes):
    stop = time.time() + minutes * 60
    while True:
        info, have, over = state(run)
        first, second = (sum(x.endswith(f".{n}.json") for x in have) for n in (1, 2))
        print(time.strftime("%H:%M UTC", time.gmtime()), f"{first} of {len(info['missions'])} missions played, {second} played again at normal speed", flush=True)
        if over or time.time() > stop:
            return
        time.sleep(300)


def cell(s):
    return re.sub(r"[|\r\n`<>@]", " ", str(s)).strip()


SETUP = re.compile(r'metamod/bin|\[StAC\]|stac\.smx|titan-api|Script execution timed out|CSceneEntity .*unable to find sequence')


def mark(x, tested=True):
    return "not tested" if not tested else "yes" if x else "no"


def steps(r, own):
    """The table's cells for one mission. A step after one that failed was never tried: "not tested"."""
    ran = r["status"] != "NOT RUN"
    loads = ran and bool(r.get("map_loads"))
    wave1 = loads and bool(r.get("wave1"))
    return [mark(r.get("map_loads"), ran), mark(r.get("wave1"), loads), mark(r.get("walks"), wave1),
            f"{r.get('won', 0)}/{r.get('total') or '?'}" if wave1 else "not tested", mark(r.get("end"), wave1),
            own if ran else "not tested", r["peak"] if ran else "not tested"]


def write(run, folder):
    info, have, over = state(run)
    os.makedirs(f"{folder}/logs", exist_ok=True)
    rows = []
    for m in info["missions"]:
        got = {n: json.loads(blob(run, f"{m['mission']}.{n}.json")) for n in (1, 2) if f"{m['mission']}.{n}.json" in have}
        last = got.get(2) or got.get(1)
        if not last:
            last = {"status": "NOT RUN", "why": "the run ended before its turn"}
        elif last["status"] != "PASS" and 2 not in got:
            last = dict(last, why=last["why"] + " (not played again at normal speed)")
        rows.append(dict(m, **{k: v for k, v in last.items() if k not in m}, tries=len(got), peak=max([r.get("peak_mb", 0) for r in got.values()] or [0])))
        for n in got:
            with open(f"{folder}/logs/{m['mission']}.{n}.log.gz", "wb") as f:
                f.write(blob(run, f"{m['mission']}.{n}.log.gz"))
    for x in have:
        if x.startswith("machine-") and x.endswith(".log"):
            with open(f"{folder}/logs/{x}", "wb") as f:
                f.write(blob(run, x))
    rows.sort(key=lambda r: (r["map"], r["mission"].lower()))
    # Errors of the offline test setup, not of a mission: titan plugins that need the network, the anti-cheat that sees
    # sv_cheats (the test sets it), metamod's 64-bit loader, bot taunts. The table counts only the others; results.csv has all.
    played = [r for r in rows if r["status"] != "NOT RUN"]
    every = collections.Counter(t for r in played for t in r.get("errors", {}))
    common = {t for t in every if SETUP.search(t)}
    own = [sorted(t for t in r.get("errors", {}) if t not in common) for r in rows]
    head = ["Mission", "Result", "Map loads", "Wave 1 starts", "Robots walk", "Waves won", "Mission ends", "Errors", "Peak MB", "Reason"]
    full = [[r["mission"], r["status"], *steps(r, len(o)), cell(r["why"])] for r, o in zip(rows, own)]
    with open(f"{folder}/results.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["Map", *head, "Tries", "Minutes", "Errors in the log"])
        for r, c in zip(rows, full):
            w.writerow([r["map"], *c, r["tries"], r.get("minutes", ""), "; ".join(f"{n} x {t}" for t, n in r.get("errors", {}).items())])

    def table(titles, lines):
        return "\n".join("| " + " | ".join(map(str, x)) + " |" for x in (titles, ["---"] * len(titles), *lines)) + "\n"

    with open(f"{folder}/table.md", "w", encoding="utf-8") as f:
        f.write(table(head, full))
    count = collections.Counter(r["status"] for r in rows)
    link = f"{os.environ.get('GITHUB_SERVER_URL', '')}/{os.environ.get('GITHUB_REPOSITORY', '')}/actions/runs/{os.environ.get('GITHUB_RUN_ID', '')}"
    text = [f"<!-- mission-test {run} -->\n**Mission test `{run}`: {count['PASS']} of {len(rows)} missions passed, {count['FAIL']} failed, {count['NOT RUN']} not played.**\n",
            f"Every mission ran on its own offline server with the live server's files, bots only. A failed mission was played once more at normal speed. "
            f"[The full table, all logs and results.csv are in the run]({link}).\n" + ("" if over else "\nThe run had not ended when this was written.\n")]
    bad = [c for c in full if c[1] == "FAIL"]  # missions not played are only counted here: results.csv lists them
    if bad:
        text.append("### Failed\n\n" + table(head, bad))
    if common:
        text.append("<details><summary>Errors of the offline test setup, not of a mission (left out of the Errors column)</summary>\n\n"
                    + table(["Missions", "Error"], [[every[t], f"`{cell(t)[:140]}`"] for t in sorted(common, key=lambda t: -every[t])]) + "\n</details>\n")
    seen, where = collections.Counter(), {}
    for r, o in zip(rows, own):
        for t in o:
            key = cell(re.sub(r"\d+", "#", t))[:140]
            seen[key] += 1
            where.setdefault(key, r["mission"])
    if seen:
        text.append("<details><summary>Most common errors in the logs</summary>\n\n" + table(["Missions", "Error", "For example"], [[n, f"`{t}`", where[t]] for t, n in seen.most_common(40)]) + "\n</details>\n")
    maps = collections.defaultdict(list)
    for r in rows:
        maps[r["map"]].append(r)
    text.append("<details><summary>Every map</summary>\n\n" + table(["Map", "Passed", "Peak MB"],
                [[m, f"{sum(r['status'] == 'PASS' for r in x)}/{len(x)}", max(r["peak"] for r in x)] for m, x in maps.items()]) + "\n</details>\n")
    body = ""
    for t in text:
        if len(body) + len(t) > LIMIT:  # keep whole lines; the run has everything
            t = t[: max(0, LIMIT - len(body) - 200)].rsplit("\n", 1)[0] + "\n\nThe rest is in results.csv of the run.\n" + ("\n</details>\n" if "<details>" in t else "")
        body += t + "\n"
        if len(body) > LIMIT - 400:
            break
    with open(f"{folder}/comment.md", "w", encoding="utf-8") as f:
        f.write(body)
    print(dict(count))


if __name__ == "__main__":
    if sys.argv[1] == "wait":
        wait(sys.argv[2], float(sys.argv[3]))
    else:
        write(sys.argv[2], sys.argv[3])
