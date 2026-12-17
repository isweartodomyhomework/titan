"""Who touched titan-desktop.exe, from a Process Monitor log (#737).

For desktop-update-loop.yml with trace on, on a throwaway runner:

  python file-trace.py config <out.pmc>   Procmon settings that keep only the
                                          events on titan-desktop.exe
  python file-trace.py show <log.pml>     those events, one line each

Needs procmon-parser (pip).
"""

import sys

from procmon_parser import ProcmonLogsReader, Rule, dump_configuration

NAME = "titan-desktop.exe"

# NTSTATUS values seen on a file that is in use or gone.
RESULTS = {
    0x00000000: "SUCCESS",
    0xC0000022: "ACCESS DENIED",
    0xC0000034: "NAME NOT FOUND",
    0xC000003A: "PATH NOT FOUND",
    0xC0000043: "SHARING VIOLATION",
    0xC0000056: "DELETE PENDING",
    0xC0000121: "CANNOT DELETE",
    0xC0000101: "DIRECTORY NOT EMPTY",
}


def config(out):
    rules = [
        Rule("path", "ends_with", NAME, "include"),
        Rule("process_name", "is", "Procmon64.exe", "exclude"),
        Rule("process_name", "is", "Procmon.exe", "exclude"),
    ]
    with open(out, "wb") as f:
        # Events the filter drops are not kept: the log stays small.
        dump_configuration({"FilterRules": rules, "DestructiveFilter": 1}, f)


def show(log):
    with open(log, "rb") as f:
        events = ProcmonLogsReader(f, should_get_stacktrace=False)
        print(f"{len(events)} events on {NAME}")
        seen = set()
        skipped = 0
        for event in events:
            if not event.path.lower().endswith(NAME):
                continue
            operation = str(getattr(event.operation, "name", event.operation))
            # Reads, writes and queries: who opens, maps, closes and deletes is what counts.
            if operation in ("ReadFile", "WriteFile") or operation.startswith("Query"):
                skipped += 1
                continue
            process = event.process
            if process.pid not in seen:
                seen.add(process.pid)
                print(f"  process {process.pid}: {process.command_line or process.image_path}")
            status = event.result & 0xFFFFFFFF
            result = RESULTS.get(status, f"0x{status:08X}")
            details = ", ".join(f"{k}: {v}" for k, v in (event.details or {}).items())
            print(
                f"{event.date().strftime('%H:%M:%S.%f')} {process.process_name} ({process.pid}) "
                f"{operation} {result} {event.path}{' | ' + details if details else ''}"
            )
        print(f"{skipped} reads, writes and queries not shown")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "config":
        config(sys.argv[2])
    elif len(sys.argv) == 3 and sys.argv[1] == "show":
        show(sys.argv[2])
    else:
        sys.exit(__doc__)
