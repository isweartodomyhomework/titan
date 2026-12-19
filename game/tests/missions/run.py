#!/usr/bin/env python3
"""Plays a list of MvM missions, one fresh offline server each (titantf/titan#708). Runs as root on a throwaway VM.

  run.py <root> <missions.json> <servers> <hours> [user]

<root> holds base/ (the server's files without maps and secrets), maps/tf/maps/ (maps and navs) and plugins/
(mission-test.smx, story-test.smx, titan-matalk.smx). missions.json is a list of {"map", "mission"}; "talk": true plays a
Machine Attacks map with titan-matalk and its file from <root>/ma-talk/ (#715). A mission that fails at high
speed is played once more on a fresh server at normal speed, and only that second result counts.
Results go to <root>/results and, with RESULTS_URL + RESULTS_SAS in the environment, to the results store.
"""
import gzip
import json
import os
import queue
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request

ROOT, USER = sys.argv[1], (sys.argv[5] if len(sys.argv) > 5 else "tester")
END = time.time() + float(sys.argv[4]) * 3600
BASE, MAPS, OUT = f"{ROOT}/base", f"{ROOT}/maps", f"{ROOT}/results"
FAST, STUCK_FAST, STUCK_SLOW = 4, 240, 600  # times real speed; game seconds without any progress
WALL = {1: 45 * 60, 2: 150 * 60}  # real seconds for one mission, first and second try
QUIET = 420  # real seconds without a line from the server: it hangs
ERROR = re.compile(
    r"exception reported|lua.*error|error.*lua|script error|parse error|can't open|cannot find|can't find|couldn't find|"
    r"could not find|unknown (item|attribute|key)|invalid (template|item|attribute)|missing template|no free edict|"
    r"overflow|not precached|failed to (load|create)|out of memory|assert|no nav mesh|\[SM\].*(error|blaming|unable)|"
    r"bad spawn|no legal bomb|unable to", re.I)
IP = re.compile(r"\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b")
CFG = """hostname "mission test"
sv_lan 1
sv_password "offline-test"
rcon_password ""
sv_allow_point_servercommand "disallow"
sv_cheats 0
sv_pausable 0
tv_enable 0
mp_timelimit 0
mp_autoteambalance 1
exec titan-mvm.cfg
log on
sv_logecho 1
sv_logfile 0
"""


def put(name, data):
    url, sas = os.environ.get("RESULTS_URL"), os.environ.get("RESULTS_SAS")
    if not url:
        return
    headers = {"x-ms-blob-type": "BlockBlob", "x-ms-version": "2021-12-02"}
    for wait in (2, 10, 30, 60, 0):
        try:
            req = urllib.request.Request(f"{url}/{urllib.parse.quote(name)}?{sas}", data=data, method="PUT", headers=headers)
            urllib.request.urlopen(req, timeout=60).read()
            return
        except Exception as e:  # the result also stays on this machine; the run goes on
            print("upload", name, type(e).__name__, getattr(e, "code", ""), flush=True)
            time.sleep(wait)


def peak(pid):
    try:
        with open(f"/proc/{pid}/status") as f:
            return next((int(x.split()[1]) // 1024 for x in f if x.startswith("VmHWM")), 0)
    except OSError:
        return 0


def errors(text):
    seen = {}
    for line in text.splitlines():
        if ERROR.search(line) and not line.startswith("TM "):
            key = re.sub(r"^L \S+ - \S+ ", "", line).strip()[:160]
            seen[key] = seen.get(key, 0) + 1
    return dict(sorted(seen.items(), key=lambda x: -x[1])[:40])


def play(slot, job, attempt):
    """One server, one mission. Returns the result record and the server's console text."""
    d, story = f"{ROOT}/w/{slot}", job["map"].startswith("mvm_ma_")
    speed, stuck = (FAST, STUCK_FAST) if attempt == 1 else (1, STUCK_SLOW)
    shutil.rmtree(d, ignore_errors=True)
    for x in ("up/tf/addons/sourcemod/plugins", "up/tf/cfg", "up/tf/addons/sourcemod/logs", "up/tf/addons/sourcemod/data/sqlite", "work", "m", "home"):
        os.makedirs(f"{d}/{x}")
    plugin = "story-test.smx" if story else "mission-test.smx"
    shutil.copy(f"{ROOT}/plugins/{plugin}", f"{d}/up/tf/addons/sourcemod/plugins/")
    if job.get("talk"):  # #715: the map with its shorter talk timing (titan-matalk and its file)
        os.makedirs(f"{d}/up/tf/addons/sourcemod/configs/ma-talk")
        shutil.copy(f"{ROOT}/plugins/titan-matalk.smx", f"{d}/up/tf/addons/sourcemod/plugins/")
        shutil.copy(f"{ROOT}/ma-talk/{job['map']}.cfg", f"{d}/up/tf/addons/sourcemod/configs/ma-talk/")
    with open(f"{d}/up/tf/cfg/server.cfg", "w") as f:
        f.write(CFG)
    subprocess.run(["chown", "-R", USER, d], check=True)
    script = (
        f"mount -t overlay overlay -o lowerdir={MAPS}:{BASE},upperdir={d}/up,workdir={d}/work {d}/m && ip link set lo up && cd {d}/m && "
        f"export HOME={d}/home LD_LIBRARY_PATH=.:bin && exec setpriv --reuid={USER} --regid={USER} --init-groups nice -n 5 "
        f"./srcds_linux -game tf -console -norestart -insecure -nohltv -port 27015 -tmmission {job['mission']} -tmspeed {speed} -tmstuck {stuck} "
        f"+ip 127.0.0.1 +sv_lan 1 +maxplayers 32 +map {job['map']} +servercfgfile server.cfg +mapcyclefile mapcycle.txt")
    log, t0, mem, seen, why = f"{d}/console.log", time.time(), 0, (0, time.time()), ""
    with open(log, "wb") as out:
        p = subprocess.Popen(["unshare", "-m", "-n", "--propagation", "private", "bash", "-c", script], stdin=subprocess.DEVNULL, stdout=out, stderr=out)
        while p.poll() is None:
            time.sleep(2)
            mem, size, now = max(mem, peak(p.pid)), os.path.getsize(log), time.time()
            if size != seen[0]:
                seen = (size, now)
            with open(log, "rb") as f:
                f.seek(max(0, size - 3000))
                tail = f.read()
            if b"TM RESULT" in tail or b"FULL643 RESULT" in tail:
                time.sleep(2)
                break
            why = "hang" if now - seen[1] > QUIET else "time" if now - t0 > WALL[attempt] else "end of run" if now > END else ""
            if why:
                break
        if p.poll() is None:
            p.kill()
        p.wait()
    with open(log, "rb") as f:
        text = IP.sub("[ip]", f.read().decode("utf-8", "replace"))
    talk = ""
    if job.get("talk"):  # titan-matalk writes its line to SourceMod's log, not the console
        logs = f"{d}/up/tf/addons/sourcemod/logs"
        for name in sorted(x for x in os.listdir(logs) if os.path.isfile(f"{logs}/{x}")):  # skip folders such as stac/
            with open(f"{logs}/{name}", "rb") as f:
                talk += "".join(x for x in f.read().decode("utf-8", "replace").splitlines(True) if "titan-matalk" in x)
        text += "\n" + talk
    r = judge_story(text) if story else judge(text)
    if job.get("talk"):
        r["talk"] = talk.strip()[-300:]
        if "applied" not in talk:
            r.update(status="FAIL", why="titan-matalk did not apply the map's file")
    if not r.pop("ended"):
        r["status"] = "FAIL"
        r["why"] = {"hang": "the server hung", "time": "not finished in time", "end of run": "not finished before the run ended"}.get(why, f"the server crashed (exit {p.returncode})")
        r["why"] += f" in wave {r['wave']}" if r["wave"] else " while loading"
    shutil.rmtree(d, ignore_errors=True)
    return dict(job, **r, attempt=attempt, speed=5 if story else speed, peak_mb=mem, minutes=round((time.time() - t0) / 60, 1), errors=errors(text)), text


def judge(text):
    lines = [x[3:] for x in text.splitlines() if x.startswith("TM ")]
    waves, wave, total, why = [], 0, 0, ""
    for x in lines:
        a = x.split()
        kv = dict(y.split("=", 1) for y in a if "=" in y)
        try:
            if a[0] == "BEGIN":
                wave, total = int(a[1].split("/")[0]), int(a[1].split("/")[1])
            elif a[0] == "WAVE":
                waves.append({"wave": int(a[1]), "state": a[2], **{k: int(v) for k, v in kv.items() if v.isdigit()}})
            elif a[0] == "MISSION":
                total = int(kv["waves"]) if kv["waves"].isdigit() else 0
            elif a[0] == "RESULT":
                why = x.split("why=", 1)[1]
        except (IndexError, KeyError, ValueError):  # a line the console cut short, or another one written into it (#708)
            continue
    won = {w["wave"] for w in waves if w["state"] == "OK"}
    first = next((w for w in waves if w["wave"] == 1), {})
    ended = any(x.startswith("RESULT") for x in lines)
    walked = first.get("walked", 0) + first.get("tankswalked", 0) > 0 or (first.get("state") == "OK" and first.get("spawned", 0) + first.get("tanks", 0) == 0)
    bad = [f"wave {w['wave']} {w['state'].lower()}" for w in waves if w["state"] != "OK" and w["wave"] not in won]
    reasons = ([why] if why and not bad else []) + bad
    if first and not walked:
        reasons.append("robots did not leave their spawn in wave 1")
    loaded = any(x.startswith("MISSION OK") for x in lines)
    complete = any(x.startswith("COMPLETE") for x in lines)
    if ended and not reasons and not (complete and total and len(won) == total):
        reasons.append("not every wave was played")
    return {"ended": ended, "status": "FAIL" if reasons else "PASS", "why": "; ".join(reasons), "map_loads": any(x.startswith("MVM 1") for x in lines),
            "mission_loads": loaded, "wave1": any(x.startswith("BEGIN 1/") for x in lines), "walks": walked, "won": len(won), "total": total, "end": complete,
            "wave": wave, "waves": waves, "left": [x for x in lines if x.startswith(("LEFT", "ALIVE", "CAME"))][:80]}


def judge_story(text):
    """Machine Attacks: story maps with one long wave, played to the map's own end by story-test.sp."""
    lines = [x[8:] for x in text.splitlines() if x.startswith("FULL643 ")]
    res = next((x for x in lines if x.startswith("RESULT")), "")
    kv = dict(y.split("=", 1) for y in res.split() if "=" in y)
    n = {k: int(v) for k, v in kv.items() if v.isdigit()}
    ok, begun = " ENDED " in res, n.get("waveat", 0) > 0 or any("mvm_begin_wave" in x for x in lines)
    return {"ended": bool(res), "status": "PASS" if ok else "FAIL", "why": "" if ok else "the story did not reach its end", "map_loads": any(x.startswith("START") for x in lines),
            "mission_loads": begun, "wave1": begun, "walks": n.get("walked", 0) > 0, "won": int(ok), "total": 1, "end": ok, "wave": int(begun),
            "waves": [{"wave": 1, "state": "OK" if ok else "STUCK", "spawned": n.get("spawned", 0), "walked": n.get("walked", 0)}], "left": [x for x in lines if x.startswith(("AT", "STORY"))][-12:]}


def worker(slot, jobs, tries):
    while time.time() < END - 120:
        try:
            job, attempt = jobs.get(timeout=5)
        except queue.Empty:
            if tries["open"] == 0:
                return
            continue
        try:
            r, text = play(slot, job, attempt)
        except Exception as e:  # a fault of the test itself must not look like a passed mission
            r, text = dict(job, status="FAIL", why=f"test fault: {type(e).__name__}: {e}"[:200], attempt=attempt), ""
            try:  # keep the server's console for the fault, if it is still there
                with open(f"{ROOT}/w/{slot}/console.log", "rb") as f:
                    text = IP.sub("[ip]", f.read().decode("utf-8", "replace"))
            except OSError:
                pass
        name = f"{job['mission']}{'.talk' if job.get('talk') else ''}.{attempt}"
        with open(f"{OUT}/{name}.json", "w") as f:
            json.dump(r, f)
        log = gzip.compress(text.encode())
        with open(f"{OUT}/{name}.log.gz", "wb") as f:
            f.write(log)
        put(f"{name}.log.gz", log)
        put(f"{name}.json", json.dumps(r).encode())
        print(time.strftime("%H:%M:%S"), name, r["status"], r["why"], f"{r.get('won')}/{r.get('total')} {r.get('peak_mb')}MB {r.get('minutes')}min", flush=True)
        if r["status"] != "PASS" and attempt == 1:
            jobs.put((job, 2))
        else:
            with tries["lock"]:
                tries["open"] -= 1


def main():
    os.makedirs(OUT, exist_ok=True)
    with open(sys.argv[2]) as f:
        todo = json.load(f)
    jobs, tries = queue.Queue(), {"open": len(todo), "lock": threading.Lock()}
    for j in todo:
        jobs.put((j, 1))
    threads = [threading.Thread(target=worker, args=(i, jobs, tries)) for i in range(int(sys.argv[3]))]
    for t in threads:
        t.start()
        time.sleep(0.5)
    for t in threads:
        t.join()
    print("finished, missions without a result:", tries["open"], flush=True)


if __name__ == "__main__":
    main()
