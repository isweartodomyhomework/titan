#!/usr/bin/env python3
"""Upload a TF2 server minidump to the Accelerator crash site, outside the game process (titantf/titan#1093).

Accelerator (the SourceMod extension) uploads dumps it finds at boot, but on 13 Dec 2026 it crashed the server
on every boot while a dump was pending, so game/server/crash-capture.sh moves dumps away first. This script
does Accelerator's upload instead, with the same two requests (extension/extension.cpp, UploadThread):

  1. presubmit: a crash signature (system, crash reason, module list, crashing thread's frames), built here
     from rust-minidump's `minidump-stackwalk --json` instead of breakpad in-process;
  2. upload: the dump and its .txt with the presubmit token. The reply is the crash link.

Symbol and binary uploads that the site may ask for are skipped (Accelerator's MinidumpSymbolUpload 0).
Usage: crash-upload.py <dump.dmp> [--stackwalk PATH] [--core-cfg PATH] [--server-id-file PATH] [--version V]
Prints one line: "uploaded: <reply>", "skipped: <why>" or "failed: <why>"; exit 0 only for uploaded/skipped.
"""
import argparse
import json
import os
import re
import struct
import subprocess
import sys
import urllib.request
import uuid

SM = "/srv/tf2/server/tf/addons/sourcemod"
DEFAULT_URL = "http://crash.limetech.org/submit"


def core_cfg_value(path, key):
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            for line in f:
                m = re.match(r'\s*"%s"\s+"([^"]*)"' % re.escape(key), line)
                if m:
                    return m.group(1)
    except OSError:
        pass
    return None


def dump_time_date_stamp(path):
    # MINIDUMP_HEADER: Signature, Version, NumberOfStreams, StreamDirectoryRva, CheckSum, TimeDateStamp (u32 each)
    with open(path, "rb") as f:
        head = f.read(24)
    if len(head) < 24 or head[:4] != b"MDMP":
        raise ValueError("not a minidump")
    return struct.unpack_from("<I", head, 20)[0]


def _hex(v):
    return int(v, 16) if isinstance(v, str) else int(v)


def signature(walk, time_date_stamp):
    """Accelerator's CrashSignature line (version 2) from minidump-stackwalk --json output."""
    sysinfo = walk.get("system_info") or {}
    os_name = sysinfo.get("os") or ""
    os_short = {"Linux": "linux", "Windows NT": "windows", "Mac OS X": "mac"}.get(os_name, os_name.lower())
    cpu = sysinfo.get("cpu_arch") or ""
    crash = walk.get("crash_info") or {}
    crashed = 1 if crash.get("type") else 0
    # breakpad writes "SIGSEGV /SEGV_MAPERR", rust-minidump "SIGSEGV / SEGV_MAPERR"
    reason = (crash.get("type") or "").replace(" / ", " /")
    address = _hex(crash.get("address") or "0x0")
    thread = crash.get("crashing_thread")
    if thread is None:
        thread = 0
    parts = ["2", str(time_date_stamp), os_short, cpu, str(crashed), reason, "%x" % address, str(thread)]

    modules = walk.get("modules") or []
    bases = []
    for m in modules:
        parts += ["M", os.path.basename(m.get("debug_file") or ""), m.get("debug_id") or ""]
        bases.append((_hex(m["base_addr"]), _hex(m["end_addr"])))

    frames = ((walk.get("crashing_thread") or {}).get("frames") or [])[:1024]
    for fr in frames:
        instruction = _hex(fr["offset"])
        # breakpad's ReturnAddress(): the caller frames' instruction is return address - 1
        ret = instruction if fr.get("trust") == "context" else instruction + 1
        index = -1
        for i, (lo, hi) in enumerate(bases):
            if lo <= instruction < hi:
                index = i
                break
        parts += ["F", str(index), "%x" % (ret - bases[index][0] if index >= 0 else ret)]
    return "|".join(parts), len(modules)


def parse_presubmit(reply, module_count):
    """('Y'|'N'|'M'|'E'|'?', token). Same rules as Accelerator's PresubmitCrashDump."""
    reply = reply.rstrip("\n")
    if len(reply) < 2:
        return "?", ""
    kind = reply[0]
    if kind not in "YNM" or reply[1] != "|":
        return ("E" if kind == "E" else "?"), ""
    token = ""
    if len(reply) - 2 > module_count and reply[2 + module_count] == "|":
        token = reply[3 + module_count:].split("|", 1)[0]
    return kind, token


def post(url, fields, files, timeout):
    boundary = "----titan" + uuid.uuid4().hex
    body = bytearray()
    for k, v in fields:
        body += ('--%s\r\nContent-Disposition: form-data; name="%s"\r\n\r\n' % (boundary, k)).encode()
        body += v.encode() + b"\r\n"
    for k, path in files:
        with open(path, "rb") as f:
            data = f.read()
        body += ('--%s\r\nContent-Disposition: form-data; name="%s"; filename="%s"\r\n'
                 "Content-Type: application/octet-stream\r\n\r\n" % (boundary, k, os.path.basename(path))).encode()
        body += data + b"\r\n"
    body += ("--%s--\r\n" % boundary).encode()
    req = urllib.request.Request(url, data=bytes(body), method="POST",
                                 headers={"Content-Type": "multipart/form-data; boundary=" + boundary})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace").strip()


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("dump")
    ap.add_argument("--stackwalk", default="/srv/titan/bin/minidump-stackwalk")
    ap.add_argument("--core-cfg", default=SM + "/configs/core.cfg")
    ap.add_argument("--server-id-file", default=SM + "/data/dumps/server-id.txt")
    ap.add_argument("--version", default="2.6.0")
    ap.add_argument("--timeout", type=int, default=25)
    a = ap.parse_args(argv)

    try:
        tds = dump_time_date_stamp(a.dump)
        out = subprocess.run([a.stackwalk, "--json", a.dump], capture_output=True, timeout=120, check=True).stdout
        sig, module_count = signature(json.loads(out), tds)
    except (OSError, ValueError, subprocess.SubprocessError) as e:
        print("failed: local processing: %s" % e)
        return 1

    account = core_cfg_value(a.core_cfg, "MinidumpAccount")
    url = core_cfg_value(a.core_cfg, "MinidumpUrl") or DEFAULT_URL
    try:
        with open(a.server_id_file, encoding="ascii", errors="replace") as f:
            server_id = f.read(36)
    except OSError:
        server_id = ""
    common = ([("UserID", account)] if account else []) + [("ExtensionVersion", a.version), ("ServerID", server_id)]

    try:
        kind, token = parse_presubmit(post(url, common + [("CrashSignature", sig)], [], a.timeout), module_count)
    except OSError as e:
        print("failed: presubmit: %s" % e)
        return 1
    if kind == "N":
        print("skipped: the crash site already has this crash")
        return 0
    if kind not in "YM":
        print("failed: presubmit reply not understood")
        return 1

    files = [] if kind == "M" else [("upload_file_minidump", a.dump)]
    if os.path.isfile(a.dump + ".txt"):
        files.append(("upload_file_metadata", a.dump + ".txt"))
    fields = ([("UserID", account)] if account else []) + [
        ("GameDirectory", "tf"), ("ExtensionVersion", a.version), ("ServerID", server_id)]
    if token:
        fields.append(("PresubmitToken", token))
    try:
        reply = post(url, fields, files, a.timeout)
    except OSError as e:
        print("failed: upload: %s" % e)
        return 1
    reply = " ".join(reply.split())[:300]
    if "Crash ID" not in reply and "crash.limetech.org" not in reply:
        print("failed: %s" % reply)
        return 1
    print("uploaded: %s" % reply)
    return 0


if __name__ == "__main__":
    sys.exit(main())
