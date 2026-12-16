"""GitHub Releases as a source for plugin-pull.py (--target github): which repos, which files, which checks.

Every repo below builds itself with titantf/.github sourcemod-plugin.yml. A release has the .smx files and
manifest.json (path, size, sha256 per file); the release `plugins-stable` holds the manifest of the stable one.

What stops a bad release, strongest first:
  - the sources file (root's, /etc/plugin-pull/<instance>.sources) says `updates off` unless an operator turns it on;
  - only the repos in REPOS, only over https, redirects only to GitHub's download hosts;
  - a repo can replace only the plugin names written here for it, and only files the server already has;
  - `delay <minutes>`: a release must be up that long, unchanged, before it is taken;
  - a source line may name one release tag, or the sha256 of its manifest (then nothing on GitHub can change it).
The sha256 in the manifest proves a whole, unchanged download. It does not prove who made the release: somebody who
can push to a repo can publish a release with matching hashes. Use a pinned sha256 where that matters.
"""
import hashlib, json, os, re, time, urllib.parse, urllib.request

GITHUB = "https://github.com"
HOSTS = {"github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"}
OWNER = "titantf"
STABLE_TAG = "plugins-stable"
PLUGINS = "addons/sourcemod/plugins/"
TAG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,91}\.smx$")
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
MAX_MANIFEST = 1024 * 1024
MAX_FILE = 32 * 1024 * 1024

# Repo -> the plugins it may replace. titan-*.smx and the server's own plugins (game/server/plugins) are titan's.
REPOS = {
    "titan": {"addcond", "mvm_headshots", "mvm_jumptowave", "mvm_restart_wave", "mvm_speedmode", "tf2x10",
              "tf2x1000", "translationhook", "unrestricted_fov", "vshbots_move"},
    "1-vs-All-Respawn": {"respawn"},
    "Any-Headshot": {"headshots"},
    "Bowling": {"bowling"},
    "Change-Class-on-Kill": {"change-class-on-kill"},
    "ClassWarfare-Arena": {"arena_classwars"},
    "ClassWarfare-MvM": {"mvm_classwars"},
    "Freak-Fortress-x10": {"tf2x10_redonly"},
    "Free-For-All": {"ffa"},
    "Infection": {"infection"},
    "Resize-Mod": {"resize-mod"},
    "Resize-Projectiles": {"resize-projectiles"},
    "Server-Refresh": {"server-refresh"},
    "Sudden-Death": {"sudden-death"},
    "Teleport-on-Kill": {"teleport-on-kill"},
    "Total-Mayhem": {"totalmayhem"},
    "Weapon-Multipliers": {"tf2x10", "tf2x100", "tf2x1000"},
}


class HostCheck(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        u = urllib.parse.urlparse(newurl)
        if u.scheme != "https" or u.hostname not in HOSTS:
            raise ValueError(f"redirect to {u.scheme}://{u.hostname} refused")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def get(url, limit, timeout):
    opener = urllib.request.build_opener(HostCheck)
    with opener.open(urllib.request.Request(url, headers={"User-Agent": "titan-plugin-pull/2"}), timeout=timeout) as r:
        data = r.read(limit + 1)
    if len(data) > limit:
        raise ValueError(f"{url}: larger than {limit} bytes")
    return data


def may_replace(repo, name):
    base = name[:-len(".smx")]
    return base in REPOS[repo] or (repo == "titan" and base.startswith("titan-"))


def read_sources(path):
    """(on, delay in seconds, [(repo, channel, manifest sha256 or None)]). Any line it does not know is an error."""
    on, delay, sources = False, 0, []
    with open(path) as f:
        for no, line in enumerate(f, 1):
            w = line.split("#", 1)[0].split()
            if not w:
                continue
            if w[0] == "updates" and len(w) == 2 and w[1] in ("on", "off"):
                on = w[1] == "on"
            elif w[0] == "delay" and len(w) == 2 and re.match(r"^\d{1,5}$", w[1]):
                delay = int(w[1]) * 60
            elif (w[0] in REPOS and w[0] not in [s[0] for s in sources] and len(w) in (2, 3) and TAG_RE.match(w[1])
                  and (len(w) == 2 or SHA_RE.match(w[2].removeprefix("sha256=")))):
                sources.append((w[0], w[1], w[2].removeprefix("sha256=") if len(w) == 3 else None))
            else:
                raise ValueError(f"{path} line {no}: not understood (unknown repo, repeated repo or bad value)")
    return on, delay, sources


def load(source, sources, plugins_dir, timeout):
    """The manifest of one source as {key, version, sha, files, notes}; every file has name, size, sha256, url."""
    repo, channel, pin = source
    base = f"{GITHUB}/{OWNER}/{repo}/releases/download"
    raw = get(f"{base}/{STABLE_TAG if channel == 'stable' else channel}/manifest.json", MAX_MANIFEST, timeout)
    sha = hashlib.sha256(raw).hexdigest()
    if pin and sha != pin:
        raise ValueError(f"manifest sha256 is {sha}, pinned to {pin}")
    m = json.loads(raw)
    if not isinstance(m, dict) or m.get("schema") != 1 or str(m.get("repo")).lower() != f"{OWNER}/{repo}".lower():
        raise ValueError(f"manifest: not a schema 1 manifest of {OWNER}/{repo}")
    tag = m.get("tag")
    if not isinstance(tag, str) or not TAG_RE.match(tag) or (channel != "stable" and tag != channel):
        raise ValueError(f"manifest: bad tag {str(tag)[:80]!r}")
    if not isinstance(m.get("files"), list):
        raise ValueError("manifest: no files")
    taken = {n for r, _, _ in sources if r != repo for n in REPOS[r]} if repo == "titan" else set()
    files, notes, seen = [], [], set()
    for f in m["files"]:
        path, size, digest = (f.get(k) for k in ("path", "size", "sha256")) if isinstance(f, dict) else (None,) * 3
        if not (isinstance(path, str) and isinstance(digest, str) and SHA_RE.match(digest) and type(size) is int):
            raise ValueError(f"manifest: bad entry {str(path)[:100]!r}")
        if path.startswith(PLUGINS) and path.endswith(".smx"):
            name = path[len(PLUGINS):]
            if not NAME_RE.match(name) or f.get("asset") != name or name in seen or not 0 < size <= MAX_FILE:
                raise ValueError(f"manifest: bad entry {path[:100]!r}")
            seen.add(name)
            if not may_replace(repo, name):
                if repo == "titan":  # a new server plugin that is not in REPOS here yet: it waits for setup.sh
                    continue
                raise ValueError(f"manifest: {name} is not a plugin of {repo}")
            # Never adds a plugin: what is not in plugins/ (or sits in plugins/disabled) is not on this server.
            if name[:-4] not in taken and os.path.isfile(os.path.join(plugins_dir, name)):
                files.append({"name": name, "size": size, "sha256": digest, "url": f"{base}/{tag}/{name}"})
        elif re.match(r"^addons/sourcemod/(gamedata|translations)/[A-Za-z0-9][A-Za-z0-9._/-]*$", path) and ".." not in path:
            local = os.path.join(plugins_dir, "..", path[len("addons/sourcemod/"):])
            if not os.path.isfile(local) or hashlib.sha256(open(local, "rb").read()).hexdigest() != digest:
                notes.append(path[len("addons/sourcemod/"):])
    return {"key": f"github/{repo}", "version": tag, "sha": sha, "files": files, "notes": notes, "pinned": bool(pin)}


def wait(seen, key, sha, delay):
    """Seconds this manifest still has to wait; the clock starts when this server first sees it."""
    if seen.get(key, {}).get("sha") != sha:
        seen[key] = {"sha": sha, "first": int(time.time())}
    return max(0, seen[key]["first"] + delay - int(time.time()))
