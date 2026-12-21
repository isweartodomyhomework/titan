#!/usr/bin/env bash
# One job of ci.yml's test matrix, on a 4-core GitHub-hosted runner:
#   0    query-plan guards (no COLLSCAN, no blocking sort, bounded
#        docsExamined) and security regressions (rate-limit store cost, IPv6
#        /64 buckets, staff grant expiry, atomic ban appeal, Discord relay
#        escaping), each named on its own, then the other packages' tests;
#   1-6  server shards 3g-2, 3g-1 and 3g of 18, side by side (each test
#        process has a database of its own, packages/db/src/testing.ts).
#        SHARDS (default 18) must stay 3 x the server groups in ci.yml.
# First waits for the MongoDB replica set ci.yml starts in the background
# ($RUNNER_TEMP/mongo.rc). Each part's output is one log group; each failed
# part is an ::error:: line, and the job fails when any part failed.
set -uo pipefail
group="${1:?usage: test-group.sh <0-6>}"
shards="${SHARDS:-18}"
tmp="${RUNNER_TEMP:-/tmp}"
failed=()

# mongo-replset.sh gives up on its own within about 6 minutes.
for _ in $(seq 1 420); do [ -f "$tmp/mongo.rc" ] && break; sleep 1; done
echo "::group::MongoDB replica set"
cat "$tmp/mongo.log" 2>/dev/null
echo "::endgroup::"
if [ "$(cat "$tmp/mongo.rc" 2>/dev/null)" != 0 ]; then
  echo "::error::The MongoDB replica set did not start"
  exit 1
fi

part() { # <name> <command...>: one part, in order, named in the log
  local name="$1"
  shift
  echo "::group::$name"
  "$@" || failed+=("$name")
  echo "::endgroup::"
}

if [ "$group" = 0 ]; then
  part "Query plans" bun run test:query-plans
  part "Security regressions" bun run test:security
  part "Tests (other packages)" bunx turbo run test --filter=!server
else
  pids=()
  for s in $((group * 3 - 2)) $((group * 3 - 1)) $((group * 3)); do
    bun run --cwd apps/server test --shard="$s/$shards" > "$tmp/shard-$s.log" 2>&1 &
    pids+=("$s:$!")
  done
  for p in "${pids[@]}"; do
    s="${p%%:*}"
    wait "${p#*:}" || failed+=("Server shard $s of $shards")
    echo "::group::Server shard $s of $shards"
    cat "$tmp/shard-$s.log"
    echo "::endgroup::"
  done
fi

for name in "${failed[@]}"; do
  echo "::error::$name failed"
  case "$name" in
    "Server shard "*) s="${name#Server shard }"; grep -E '^\(fail\)' "$tmp/shard-${s%% *}.log" || true ;;
  esac
done
[ "${#failed[@]}" -eq 0 ]
