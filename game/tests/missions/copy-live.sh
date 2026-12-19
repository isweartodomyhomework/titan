#!/bin/bash
# Copies the live MvM server's files to the test store (titantf/titan#708). Run on the live server, read only, at low
# priority: STORE=<storage account> SAS=<write SAS of the "files" container> bash copy-live.sh
#   base.tar.zst  the server without maps, logs, downloads and secrets
#   maps.tar      the rotation's maps with their navs
#   allmaps.txt   every map on the disk, pops.txt every mission file (for inventory.py)
# MAPLIST=<file> takes the maps from that list instead of the server's map cycle, and PREFIX=<name>/ puts the files
# under that name, as for a Multi-Mod server's map sweep (stock maps only: the sweep gets the rest from FastDL).
set -u
MAPLIST=${MAPLIST:-/etc/titan/mapcycle.txt}
P=${PREFIX:-}
: "${STORE:?}" "${SAS:?}"
B="https://$STORE.blob.core.windows.net/files"
cd /srv/tf2/server
UP=$(mktemp --suffix=.py)
LIST=$(mktemp)
FILES=$(mktemp)
trap 'rm -f "$UP" "$LIST" "$FILES"' EXIT
cat > "$UP" <<'P'
import base64, os, sys, urllib.request
url, sas = sys.argv[1], os.environ["SAS"]; ids = []; n = 0
def put(u, d):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(u, data=d, method="PUT", headers={"x-ms-version": "2021-12-02"}), timeout=120).read()
        except Exception as e: err = type(e).__name__ + " " + str(getattr(e, "code", ""))
    sys.exit("upload failed: " + err)
while True:
    d = sys.stdin.buffer.read(32 << 20)
    if not d: break
    i = base64.b64encode(b"%08d" % len(ids)).decode(); put(f"{url}?comp=block&blockid={urllib.request.quote(i)}&{sas}", d); ids.append(i); n += len(d)
put(f"{url}?comp=blocklist&{sas}", ("<BlockList>" + "".join(f"<Latest>{i}</Latest>" for i in ids) + "</BlockList>").encode()); print(url.rsplit("/", 1)[1], n, "bytes")
P
export SAS
N="nice -n 19 ionice -c3"
$N tar -c --exclude='tf/maps' --exclude='tf/cfg/titan-secrets.cfg' --exclude='tf/cfg/server.cfg' --exclude='tf/addons/sourcemod/logs/*' \
	--exclude='tf/addons/sourcemod/data/dumps/*' --exclude='tf/addons/sourcemod/data/sqlite/*' --exclude='tf/logs/*' --exclude='tf/download' \
	--exclude='tf/downloads' --exclude='tf/replay' --exclude='*.log' --exclude='tf/addons/sourcemod/configs/admins*' --exclude='tf/cfg/banned_*.cfg' \
	--exclude='tf/sigsegv*token*' --exclude='steamapps' . | $N zstd -q -2 -T1 | $N python3 "$UP" "$B/${P}base.tar.zst"
sed 's#//.*##; s/[[:space:]]*$//' "$MAPLIST" | grep . | sort -u > "$LIST"
while read -r m; do for e in bsp nav; do [ -f "tf/maps/$m.$e" ] && echo "$m.$e"; done; done < "$LIST" > "$FILES"
$N tar -c -C tf/maps -T "$FILES" | $N python3 "$UP" "$B/${P}maps.tar"
(cd tf && ls maps/*.bsp | sed 's#maps/##; s/\.bsp$//') | $N python3 "$UP" "$B/${P}allmaps.txt"
(cd tf && for d in scripts/population custom/titan-mvm-archive/scripts/population; do ls $d | sed "s#^#$d/#"; done) | $N python3 "$UP" "$B/${P}pops.txt"
