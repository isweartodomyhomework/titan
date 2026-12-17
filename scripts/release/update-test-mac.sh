#!/usr/bin/env bash
# The update over Titan Desktop on a Mac (#723), with the real files.
#
# The updater swaps what is inside the .app it runs from, so an updated Mac has
# the new app in `Titan Desktop.app` until its first start, which gives the folder
# the new name. Installs a release with the old name, puts the new app in
# the same place, starts it, and expects one app: Titan Launcher.app, running.
# Changes this machine: for a throwaway runner only.
#
#   scripts/release/update-test-mac.sh <folder with the bundles> <x.y.z>
set -euo pipefail

bundles=$1
version=$2
# A release with the old name. This file never changes.
old_url=https://downloads.titan.tf/launcher/releases/0.2.4/Titan.Desktop_aarch64.app.tar.gz
old_hash=7772172e175896689923e63c84849e26005dfab710180a88d6fd248980b4fdee

work=$(mktemp -d)
apps="$work/Applications"
mkdir -p "$apps" "$work/new"
trap 'pkill -x titan-desktop || true; rm -rf "$work"' EXIT

fail() {
  echo "::error::$1"
  ls -la "$apps"
  pgrep -fl titan-desktop || true
  exit 1
}

if pgrep -x titan-desktop > /dev/null; then
  fail "Titan is running on this machine: run this on a throwaway runner"
fi
curl -fsS "$old_url" -o "$work/old.tar.gz"
echo "$old_hash  $work/old.tar.gz" | shasum -a 256 -c -
tar -xzf "$work/old.tar.gz" -C "$apps"
[ -d "$apps/Titan Desktop.app" ] || fail "the old release has no Titan Desktop.app"

tar -xzf "$bundles"/*.app.tar.gz -C "$work/new"
rm -rf "$apps/Titan Desktop.app"
mv "$work/new/Titan Launcher.app" "$apps/Titan Desktop.app"

open "$apps/Titan Desktop.app"
for _ in $(seq 60); do
  if pgrep -f "Titan Launcher.app/Contents/MacOS/titan-desktop" > /dev/null; then
    break
  fi
  sleep 1
done
sleep 5

[ ! -e "$apps/Titan Desktop.app" ] || fail "the app still has the old name"
[ -d "$apps/Titan Launcher.app" ] || fail "there is no Titan Launcher.app"
[ "$(pgrep -x titan-desktop | wc -l | tr -d ' ')" = 1 ] || fail "not exactly one Titan is running"
pgrep -fl "Titan Launcher.app/Contents/MacOS/titan-desktop" || fail "the renamed app is not running"
codesign --verify --deep --strict "$apps/Titan Launcher.app"
plist="$apps/Titan Launcher.app/Contents/Info.plist"
[ "$(plutil -extract CFBundleShortVersionString raw "$plist")" = "$version" ] || fail "the app is not $version"
[ "$(plutil -extract CFBundleIdentifier raw "$plist")" = tf.titan.desktop ] || fail "the identifier changed"
echo "The update ends with one Titan Launcher.app, running."
