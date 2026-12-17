#!/bin/bash
# First boot of a mission test machine (titantf/titan#708). launch.py fills in the @NAMES@.
# The machine deletes nothing itself: when this script ends, however it ends, the processor goes idle and Azure
# deletes the machine ten minutes later (azure.json). Until then two low-priority loops keep it from looking idle.
FILES='@FILES@' FILES_SAS='@FILES_SAS@' PART='@PART@'
export RESULTS_URL='@RESULTS_URL@' RESULTS_SAS='@RESULTS_SAS@'
ROOT=/srv/test LOG=/var/log/mission-test.log
exec > "$LOG" 2>&1
put() { curl -sS -m 120 --retry 5 -o /dev/null -X PUT -H 'x-ms-blob-type: BlockBlob' -H 'x-ms-version: 2021-12-02' --data-binary @"$1" "$RESULTS_URL/$2?$RESULTS_SAS"; }
for _ in 1 2; do timeout 8h nice -n 19 bash -c 'while :; do :; done' & done
BUSY=$(jobs -p)
(while sleep 60; do { date -u; uptime; free -m | sed -n 2p; df -h / | tail -1; tail -n 400 "$LOG"; } > /tmp/state; put /tmp/state "machine-$PART.txt"; done) &
BUSY="$BUSY $!"
finish() {
	code=$?
	set +e
	echo "script ended with $code"
	put "$LOG" "machine-$PART.log"
	echo "$code" > /tmp/done; put /tmp/done "machine-$PART.done"
	pkill srcds_linux
	kill $BUSY
}
trap finish EXIT
set -eo pipefail
get() { curl -sS --fail --retry 8 --retry-all-errors -H 'x-ms-version: 2021-12-02' "$FILES/$1?$FILES_SAS"; }

export DEBIAN_FRONTEND=noninteractive
systemctl stop unattended-upgrades || true
dpkg --add-architecture i386
for n in 1 2 3 4 5; do
	apt-get -o DPkg::Lock::Timeout=300 update -qq && apt-get -o DPkg::Lock::Timeout=300 install -y -qq zstd python3 lib32gcc-s1 lib32stdc++6 \
		libcurl4-gnutls-dev:i386 libtinfo5:i386 libncurses5:i386 libsdl2-2.0-0:i386 > /dev/null && break
	[ $n = 5 ] && exit 1
	sleep 20
done
useradd -m tester
mkdir -p $ROOT/base $ROOT/maps/tf/maps $ROOT/w
get "@KIT@" | tar xz -C $ROOT
(get base.tar.zst | tar x --zstd -C $ROOT/base) & one=$!
get maps.tar | tar x -C $ROOT/maps/tf/maps
wait $one
chown -R tester:tester $ROOT/base $ROOT/maps $ROOT/w
echo "files are here at $(date -u +%T)"
python3 $ROOT/run.py $ROOT "$ROOT/part-$PART.json" @SERVERS@ @HOURS@ tester
