#!/usr/bin/env python3
"""Keep the x1000 weapon config on the release of titantf/Weapon-Multipliers (titan #60).

    weapon-config-pull.py --config <tf/addons/sourcemod/configs/x1000.default.txt> [--settings <file>]
    weapon-config-pull.py --config <file> --status      what the last run installed
    weapon-config-pull.py --config <file> --rollback    put back the config the last install replaced
    weapon-config-pull.py --config <file> --dry-run     check the release, change nothing

Every run reads the `plugins-stable` manifest.json of Weapon-Multipliers, checks GitHub's attestation of it (built by
titantf/.github sourcemod-plugin.yml from main, see plugin_github.py), downloads the x1000-<mode>.zip it names, checks
its size and sha256 and takes only addons/sourcemod/configs/x1000.default.txt out of it. The file must parse, have
the root tf2x1000_base_items, at least MIN_BLOCKS weapons and no value longer than 7 characters (the plugin cuts them).

When the config differs from the one on the server, it first says so in chat through the server console
(`console` in the settings, a pipe into srcds) and only then swaps the file in by rename. The plugin reads its config
when a map starts, so the new stats apply at the next map change: nothing here changes the map or reloads a plugin.
No chat warning, no install: it tries again on the next run. The plugin (.smx) is never touched, nor any other file.
The replaced configs are kept in <state>/backup (newest KEEP). --rollback puts the last one back and holds that
release: it is not taken again (held.json), a newer release is.

Settings (root's file, read on every run; a line it does not know is an error):
    updates on|off            off: nothing is downloaded or changed
    mode safe|pure            which x1000 zip (safe: the entity-limit-safe config the servers run)
    delay <minutes>           a release is taken only after this server has seen it unchanged that long
    console <path>            the pipe into the srcds console
Run as root (the console pipe is root's) by weapon-config-pull.service. Exit: 0 ok (changed or not), 1 failed (nothing
changed), 2 bad use, 75 another run is busy.
"""
import argparse, datetime, fcntl, hashlib, io, json, os, re, shutil, sys, time, urllib.error, zipfile

import plugin_github as github

REPO = "Weapon-Multipliers"
CONFIG = "addons/sourcemod/configs/x1000.default.txt"
ROOT = "tf2x1000_base_items"
MIN_BLOCKS = 100
BRACES = ("{", "}")
MAX_VALUE = 7
MAX_ZIP = 8 * 1024 * 1024
MAX_CONFIG = 2 * 1024 * 1024
KEEP = 5
WARNING = "Weapon stats update {tag} is ready: it installs at the next map change."


def log(*a):
    print(*a, flush=True)


def read_settings(path):
    s = {"updates": False, "mode": "safe", "delay": 0, "console": "/run/alchemy-console/titan-tf2.fifo"}
    with open(path) as f:
        for no, line in enumerate(f, 1):
            w = line.split("#", 1)[0].split()
            if not w:
                continue
            if w[0] == "updates" and len(w) == 2 and w[1] in ("on", "off"):
                s["updates"] = w[1] == "on"
            elif w[0] == "mode" and len(w) == 2 and w[1] in ("safe", "pure"):
                s["mode"] = w[1]
            elif w[0] == "delay" and len(w) == 2 and re.match(r"^\d{1,5}$", w[1]):
                s["delay"] = int(w[1]) * 60
            elif w[0] == "console" and len(w) == 2 and w[1].startswith("/"):
                s["console"] = w[1]
            else:
                raise ValueError(f"{path} line {no}: not understood")
    return s


def tokens(text):
    i, n = 0, len(text)
    while i < n:
        c = text[i]
        if c.isspace():
            i += 1
        elif text.startswith("//", i):
            j = text.find("\n", i)
            i = n if j < 0 else j
        elif c in BRACES:
            yield c
            i += 1
        elif c == '"':
            j = text.find('"', i + 1)
            if j < 0 or "\n" in text[i + 1:j]:
                raise ValueError("config: unclosed quote")
            yield text[i + 1:j]
            i = j + 1
        else:
            j = i
            while j < n and not text[j].isspace() and text[j] not in '{}"':
                j += 1
            yield text[i:j]
            i = j


def check_config(data):
    """Raises unless `data` is a config the x1000 plugin reads whole. Returns the number of weapon blocks."""
    if len(data) > MAX_CONFIG:
        raise ValueError("config: too large")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise ValueError("config: not UTF-8") from None
    t = list(tokens(text))
    if len(t) < 3 or t[0] != ROOT or t[1] != "{" or t[-1] != "}":
        raise ValueError(f"config: root is not {ROOT}")
    blocks, i, end = 0, 2, len(t) - 1
    while i < end:
        if t[i] in BRACES or i + 1 >= end or t[i + 1] != "{":
            raise ValueError(f"config: bad weapon block at token {i}")
        i += 2
        while i < end and t[i] != "}":
            if t[i] == "{" or i + 1 >= end or t[i + 1] in BRACES:
                raise ValueError(f"config: bad stat at token {i}")
            if len(t[i + 1]) > MAX_VALUE:
                raise ValueError(f"config: value {t[i + 1]!r} of {t[i]!r} is longer than {MAX_VALUE}")
            i += 2
        if i >= end:
            raise ValueError("config: unbalanced braces")
        blocks, i = blocks + 1, i + 1
    if blocks < MIN_BLOCKS:
        raise ValueError(f"config: only {blocks} weapon blocks")
    return blocks


def release(mode, timeout):
    """(manifest bytes, manifest dict, zip entry) of the stable release, the manifest not yet attested."""
    base = f"{github.GITHUB}/{github.OWNER}/{REPO}/releases/download"
    raw = github.get(f"{base}/{github.STABLE_TAG}/manifest.json", github.MAX_MANIFEST, timeout)
    m = json.loads(raw)
    if not isinstance(m, dict) or m.get("schema") != 1 or str(m.get("repo")).lower() != f"{github.OWNER}/{REPO}".lower():
        raise ValueError(f"manifest: not a schema 1 manifest of {github.OWNER}/{REPO}")
    tag = m.get("tag")
    if not isinstance(tag, str) or not github.TAG_RE.match(tag):
        raise ValueError(f"manifest: bad tag {str(tag)[:80]!r}")
    want = f"x1000-{mode}.zip"
    extras = m.get("extras") if isinstance(m.get("extras"), list) else []
    z = [e for e in extras if isinstance(e, dict) and e.get("asset") == want]
    if len(z) != 1 or not isinstance(z[0].get("sha256"), str) or not github.SHA_RE.match(z[0]["sha256"]) \
            or type(z[0].get("size")) is not int or not 0 < z[0]["size"] <= MAX_ZIP:
        raise ValueError(f"manifest: no good entry for {want}")
    return raw, m, {"url": f"{base}/{tag}/{want}", "bundle": f"{base}/{tag}/{github.BUNDLE}", **z[0]}


def config_from_zip(blob, entry):
    if len(blob) != entry["size"] or hashlib.sha256(blob).hexdigest() != entry["sha256"]:
        raise ValueError(f"{entry['asset']}: size or sha256 is not the one in the manifest")
    with zipfile.ZipFile(io.BytesIO(blob)) as zf:
        info = zf.getinfo(CONFIG)
        if info.file_size > MAX_CONFIG:
            raise ValueError("config: too large")
        return zf.read(info)


def read_json(path, empty):
    try:
        with open(path) as f:
            return json.load(f)
    except FileNotFoundError:
        return empty


def write_json(path, value):
    tmp = path + ".new"
    with open(tmp, "w") as f:
        json.dump(value, f, indent=1)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def say(console, tag):
    """The chat warning, through the srcds console pipe. Raises when nobody reads the pipe (no server)."""
    line = "sm_say " + re.sub(r"[^A-Za-z0-9 .,:_-]", "", WARNING.format(tag=tag)) + "\n"
    fd = os.open(console, os.O_WRONLY | os.O_NONBLOCK)
    try:
        if os.write(fd, line.encode()) != len(line):
            raise OSError("short write to the console")
    finally:
        os.close(fd)


def put(config, data):
    """Swap `data` in by rename, with the owner and mode of the file it replaces."""
    st = os.stat(config)
    tmp = f"{config}.weapon-config-pull"
    with open(tmp, "wb") as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    os.chown(tmp, st.st_uid, st.st_gid)
    os.chmod(tmp, st.st_mode & 0o777)
    os.replace(tmp, config)


def backup(state, config):
    d = os.path.join(state, "backup")
    os.makedirs(d, exist_ok=True)
    name = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + os.path.basename(config)
    shutil.copy2(config, os.path.join(d, name))
    for old in sorted(os.listdir(d))[:-KEEP]:
        os.remove(os.path.join(d, old))
    return os.path.join(d, name)


def sha_file(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def run(a):
    state = a.state_dir
    installed_path, held_path, seen_path = (os.path.join(state, n) for n in ("installed.json", "held.json", "seen.json"))
    installed = read_json(installed_path, {})
    if a.status:
        log(json.dumps(installed or {"installed": None}, indent=1))
        return 0
    if a.rollback:
        prev = installed.get("replaced")
        if not prev or not os.path.isfile(prev):
            log("nothing to roll back")
            return 1
        data = open(prev, "rb").read()
        check_config(data)
        put(a.config, data)
        held = read_json(held_path, [])
        write_json(held_path, sorted(set(held) | {installed["manifest"]}))
        write_json(installed_path, {"rolled_back": installed, "config": sha_file(a.config),
                                    "time": int(time.time())})
        log(f"rolled back {installed.get('tag')}: {prev} is back, applies at the next map change; that release is held")
        return 0

    s = read_settings(a.settings)
    if not s["updates"]:
        log(f"updates off in {a.settings}")
        return 0
    if not os.access(github.GH, os.X_OK):
        raise ValueError(f"no {github.GH}, so the attestation cannot be checked: run weapon-config-pull-install.sh again")
    raw, m, entry = release(s["mode"], a.timeout)
    msha, tag = hashlib.sha256(raw).hexdigest(), m["tag"]
    if msha in read_json(held_path, []):
        log(f"{tag} is held (rolled back): skipped")
        return 0
    if installed.get("manifest") == msha and installed.get("config") == sha_file(a.config):
        log(f"{tag} is installed")
        return 0
    seen = read_json(seen_path, {})
    left = github.wait(seen, "x1000", msha, s["delay"])
    write_json(seen_path, seen)
    if left:
        log(f"{tag}: waits {(left + 59) // 60} more minutes (delay)")
        return 0
    try:
        bundle = github.get(entry["bundle"], github.MAX_MANIFEST, a.timeout)
    except urllib.error.HTTPError as e:
        raise ValueError(f"no attestation: HTTP {e.code} for {github.BUNDLE} of {tag}") from None
    github.attested(REPO, raw, bundle)
    data = config_from_zip(github.get(entry["url"], MAX_ZIP, a.timeout), entry)
    blocks = check_config(data)
    new = hashlib.sha256(data).hexdigest()
    if new == sha_file(a.config):
        write_json(installed_path, {"tag": tag, "manifest": msha, "config": new, "time": int(time.time()),
                                    "replaced": installed.get("replaced")})
        log(f"{tag}: the config on the server is already this one")
        return 0
    if a.dry_run:
        log(f"{tag}: would install x1000-{s['mode']} config ({blocks} weapons, sha256 {new[:12]})")
        return 0
    say(s["console"], tag)
    log(f"{tag}: chat warning sent")
    prev = backup(state, a.config)
    put(a.config, data)
    write_json(installed_path, {"tag": tag, "manifest": msha, "config": new, "time": int(time.time()),
                                "mode": s["mode"], "replaced": prev})
    log(f"{tag}: x1000-{s['mode']} config installed ({blocks} weapons, sha256 {new[:12]}), applies at the next map "
        f"change; the old one is in {prev}")
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--config", required=True)
    p.add_argument("--settings", default="/etc/weapon-config-pull.conf")
    p.add_argument("--state-dir", default="/var/lib/weapon-config-pull")
    p.add_argument("--timeout", type=float, default=60)
    g = p.add_mutually_exclusive_group()
    g.add_argument("--status", action="store_true")
    g.add_argument("--rollback", action="store_true")
    g.add_argument("--dry-run", action="store_true")
    a = p.parse_args(argv)
    if not os.path.isfile(a.config):
        log(f"no such file: {a.config}")
        return 2
    os.makedirs(a.state_dir, mode=0o755, exist_ok=True)
    lock = open(os.path.join(a.state_dir, "lock"), "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        log("another run is busy")
        return 75
    try:
        return run(a)
    except (OSError, ValueError, KeyError, zipfile.BadZipFile, json.JSONDecodeError) as e:
        log(f"failed, nothing changed: {e}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
