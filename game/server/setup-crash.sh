#!/usr/bin/env bash
# Part of step 6 of setup.sh: crash uploads (titantf/titan#1093).
# Sourced by setup.sh, never run alone: it uses the variables and helpers that setup.sh defines.

# crash-capture.sh (titan-tf2 ExecStopPost, written by setup-systemd.sh) keeps each crash's dumps and sends them to the
# Accelerator crash site with crash-upload.py, which reads the dump with rust-minidump's stackwalker (pinned, checksummed).
install -m 755 "$G/server/crash-capture.sh" "$G/server/crash-upload.py" "$R/bin/"
MDSW_VER=0.28.1 MDSW_SHA=8ed65435b6fc4110e53ff4a6ec475b9f198b92dd51924fc9cee00d0c44c872c0
if [[ "$("$R/bin/minidump-stackwalk" --version 2>/dev/null)" != "minidump-stackwalk $MDSW_VER" ]]; then
	t=$(mktemp -d); f=minidump-stackwalk-x86_64-unknown-linux-musl
	if curl -fsSL --max-time 120 -o "$t/$f.tar.xz" "https://github.com/rust-minidump/rust-minidump/releases/download/v$MDSW_VER/$f.tar.xz" &&
		echo "$MDSW_SHA  $t/$f.tar.xz" | sha256sum -c --quiet - && tar -xJf "$t/$f.tar.xz" -C "$t"; then
		install -m 755 "$t/$f/minidump-stackwalk" "$R/bin/minidump-stackwalk"; say "minidump-stackwalk $MDSW_VER installed (crash uploads, #1093)"
	else
		say "WARNING: minidump-stackwalk download or checksum failed: crash dumps stay on the server only (#1093)"
	fi
	rm -rf "$t"
fi
