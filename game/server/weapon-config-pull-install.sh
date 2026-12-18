#!/bin/sh
# Install weapon-config-pull.py (titan #60) and its systemd timer: the x1000 weapon config follows the plugins-stable
# release of titantf/Weapon-Multipliers, with a chat warning, and applies at the next map change.
#
#   sudo sh weapon-config-pull-install.sh <configs dir>      e.g. /srv/tf2/server/tf/addons/sourcemod/configs
#
# The timer is installed ON and updates start ON (`updates off` in /etc/weapon-config-pull.conf stops them at once).
# Run once:  sudo systemctl start weapon-config-pull.service; journalctl -u weapon-config-pull -n 30
# Status:    sudo python3 /usr/local/lib/plugin-pull/weapon-config-pull.py --config <file> --status
# Roll back: sudo python3 /usr/local/lib/plugin-pull/weapon-config-pull.py --config <file> --rollback, then change the map
# Remove:    sudo systemctl disable --now weapon-config-pull.timer; rm /etc/systemd/system/weapon-config-pull.*
#            /etc/weapon-config-pull.conf; rm -r /var/lib/weapon-config-pull (setup.sh then installs titan's copy again)
set -eu
[ "$(id -u)" = 0 ] || { echo "run with sudo"; exit 2; }
[ $# -ge 1 ] || { sed -n '2,12p' "$0"; exit 2; }
dir=$(realpath "$1")
[ -f "$dir/x1000.default.txt" ] || { echo "no x1000.default.txt in $dir"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
# The same pinned GitHub CLI as plugin-pull-install.sh: it checks who built a release (no token needed).
GH_VERSION=$(sed -n 's/^GH_VERSION=//p' "$here/plugin-pull-install.sh")
GH_SHA256=$(sed -n 's/^GH_SHA256=//p' "$here/plugin-pull-install.sh")

install -d -m 755 /usr/local/lib/plugin-pull /var/lib/weapon-config-pull
install -m 755 "$here/weapon-config-pull.py" /usr/local/lib/plugin-pull/weapon-config-pull.py
install -m 644 "$here/plugin_github.py" /usr/local/lib/plugin-pull/plugin_github.py
if [ ! -x /usr/local/lib/plugin-pull/gh ] || [ "$(/usr/local/lib/plugin-pull/gh --version | sed -n '1s/^gh version \([0-9.]*\).*/\1/p')" != "$GH_VERSION" ]; then
	tmp=$(mktemp -d)
	trap 'rm -rf "$tmp"' EXIT
	gh=gh_${GH_VERSION}_linux_amd64
	curl -fsSL --proto '=https' --retry 3 -o "$tmp/gh.tar.gz" "https://github.com/cli/cli/releases/download/v$GH_VERSION/$gh.tar.gz"
	echo "$GH_SHA256  $tmp/gh.tar.gz" | sha256sum -c --quiet -
	tar -xzf "$tmp/gh.tar.gz" -C "$tmp" --no-same-owner "$gh/bin/gh"
	install -m 755 "$tmp/$gh/bin/gh" /usr/local/lib/plugin-pull/gh
fi
[ -f /etc/weapon-config-pull.conf ] || cat > /etc/weapon-config-pull.conf <<'EOF'
# weapon-config-pull.py (titan #60): read on every run.
updates on
mode safe
delay 5
console /run/alchemy-console/titan-tf2.fifo
EOF

cat > /etc/systemd/system/weapon-config-pull.service <<EOF
[Unit]
Description=x1000 weapon config from the Weapon-Multipliers release, chat warning, applies at the next map change (titan #60)
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 /usr/local/lib/plugin-pull/weapon-config-pull.py --config $dir/x1000.default.txt
SuccessExitStatus=75
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$dir /var/lib/weapon-config-pull -/run/alchemy-console
TimeoutStartSec=300
EOF

cat > /etc/systemd/system/weapon-config-pull.timer <<'EOF'
[Unit]
Description=x1000 weapon config from the Weapon-Multipliers release every 5 minutes (titan #60)

[Timer]
OnBootSec=3min
OnUnitActiveSec=5min
RandomizedDelaySec=30

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now weapon-config-pull.timer
echo "installed: journalctl -u weapon-config-pull; settings in /etc/weapon-config-pull.conf"
