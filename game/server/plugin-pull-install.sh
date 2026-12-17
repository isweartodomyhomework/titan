#!/bin/sh
# Install plugin-pull.py and a systemd timer for one server instance. The timer is installed OFF.
#
#   sudo sh plugin-pull-install.sh <instance> <target> <plugins dir> [run as user, default tf2]
#   e.g. sudo sh plugin-pull-install.sh x1000 titan /srv/tf2/server/tf/addons/sourcemod/plugins
# GitHub Releases of the titantf plugin repos instead of plugins.titan.tf (one or the other per plugins folder):
#   sudo sh plugin-pull-install.sh <instance> github <plugins dir> [user]
#   then list the repos in /etc/plugin-pull/<instance>.sources and set `updates on` there (it starts as `updates off`,
#   and setting it back to off stops the updates at once). This target also gets the GitHub CLI below, pinned by sha256:
#   it checks who built a release (no token needed). Without it only lines with a sha256= are updated.
#
# Turn on:   sudo systemctl enable --now plugin-pull@<instance>.timer     (pulls every 5 min)
# Run once:  sudo systemctl start plugin-pull@<instance>.service; journalctl -u plugin-pull@<instance> -n 30
# Turn off:  sudo systemctl disable --now plugin-pull@<instance>.timer
# Remove:    disable as above, then rm -r /etc/plugin-pull/<instance>.* /etc/systemd/system/plugin-pull@<instance>.service.d
#            (all instances gone: also rm /etc/systemd/system/plugin-pull@.service /etc/systemd/system/plugin-pull@.timer
#            and rm -r /usr/local/lib/plugin-pull), then systemctl daemon-reload
set -eu
# linux amd64, from gh_<version>_checksums.txt of that release. At least 2.102.0: older ones compare only the start
# of --signer-workflow.
GH_VERSION=2.107.0
GH_SHA256=3ff57ee1d323cf8ccb836f8fa4e59b9490aec0ebf596478e90f2ddd796bbb270
[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 2; }
[ $# -ge 3 ] || { sed -n '2,11p' "$0"; exit 2; }
inst=$1 target=$2 dir=$3 user=${4:-tf2}
echo "$inst" | grep -Eq '^[a-z0-9][a-z0-9_-]{0,31}$' || { echo "bad instance name"; exit 2; }
echo "$target" | grep -Eq '^[a-z0-9][a-z0-9._-]{0,63}$' || { echo "bad target"; exit 2; }
[ -d "$dir" ] || { echo "no such folder: $dir"; exit 2; }
id "$user" >/dev/null
here=$(cd "$(dirname "$0")" && pwd)

install -d -m 755 /usr/local/lib/plugin-pull /etc/plugin-pull
install -m 755 "$here/plugin-pull.py" /usr/local/lib/plugin-pull/plugin-pull.py
install -m 644 "$here/plugin_github.py" /usr/local/lib/plugin-pull/plugin_github.py
backup=$(realpath -m "$dir/../plugin-pull-backup")
install -d -m 755 -o "$user" -g "$user" "$backup"

cat > /etc/plugin-pull/"$inst".env <<EOF
PLUGIN_TARGET=$target
PLUGINS_DIR=$dir
PLUGIN_SOURCES=/etc/plugin-pull/$inst.sources
EOF
if [ "$target" = github ] && [ ! -f /etc/plugin-pull/"$inst".sources ]; then
	install -m 644 "$here/plugin-sources.example" /etc/plugin-pull/"$inst".sources
fi
if [ "$target" = github ]; then
	tmp=$(mktemp -d)
	trap 'rm -rf "$tmp"' EXIT
	gh=gh_${GH_VERSION}_linux_amd64
	if curl -fsSL --proto '=https' --retry 3 -o "$tmp/gh.tar.gz" "https://github.com/cli/cli/releases/download/v$GH_VERSION/$gh.tar.gz" \
		&& echo "$GH_SHA256  $tmp/gh.tar.gz" | sha256sum -c --quiet -; then
		tar -xzf "$tmp/gh.tar.gz" -C "$tmp" --no-same-owner "$gh/bin/gh"
		install -m 755 "$tmp/$gh/bin/gh" /usr/local/lib/plugin-pull/gh
	else
		rm -f /usr/local/lib/plugin-pull/gh
		echo "WARNING: no checked gh $GH_VERSION: lines without sha256= will be refused. Run this again." >&2
	fi
fi

cat > /etc/systemd/system/plugin-pull@.service <<'EOF'
[Unit]
Description=Pull SourceMod plugin updates for %i (staged for the next map change)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
EnvironmentFile=/etc/plugin-pull/%i.env
ExecStart=/usr/bin/python3 /usr/local/lib/plugin-pull/plugin-pull.py --target ${PLUGIN_TARGET} --plugins-dir ${PLUGINS_DIR}
SuccessExitStatus=75
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=read-only
TimeoutStartSec=900
EOF

cat > /etc/systemd/system/plugin-pull@.timer <<'EOF'
[Unit]
Description=Pull SourceMod plugin updates for %i every 5 minutes

[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
RandomizedDelaySec=30

[Install]
WantedBy=timers.target
EOF

install -d -m 755 /etc/systemd/system/plugin-pull@"$inst".service.d
cat > /etc/systemd/system/plugin-pull@"$inst".service.d/local.conf <<EOF
[Service]
User=$user
ReadWritePaths=$dir $backup
EOF

systemctl daemon-reload
echo "installed plugin-pull@$inst (target $target, $dir, user $user). Timer is OFF."
echo "turn on: sudo systemctl enable --now plugin-pull@$inst.timer"
