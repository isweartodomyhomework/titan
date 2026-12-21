#!/usr/bin/env bash
# ci.yml job Build saves .turbo/cache (unchanged apps are not rebuilt) and the
# web and docs .next/cache (Next's incremental build) once per commit, restoring
# the newest earlier one. Before the save, keep only the turbo entries of this
# build (`turbo run build --summarize` lists their hashes): the cache used to
# keep every entry it ever restored, grew to 2-5 GB a commit, took ~45 s to
# restore and save, and pushed the bun and type-check caches out of the 10 GB
# repository limit (titantf/titan#991). Never fails the job.
set -uo pipefail
shopt -s nullglob
summary=(.turbo/runs/*.json)
if [ "${#summary[@]}" -eq 0 ]; then
  echo "no turbo run summary: cache kept as is"
  exit 0
fi
keep=$(jq -r '.tasks[].hash' "${summary[@]}" | sort -u)
if [ -z "$keep" ]; then
  echo "no task hashes in the turbo run summary: cache kept as is"
  exit 0
fi
dropped=0
for f in .turbo/cache/*; do
  h=$(basename "$f")
  h=${h%%[-.]*}
  grep -qxF "$h" <<<"$keep" || { rm -rf "$f"; dropped=$((dropped + 1)); }
done
rm -rf .turbo/runs
echo "dropped $dropped old turbo cache files"
du -sh .turbo/cache apps/web/.next/cache apps/fumadocs/.next/cache 2>/dev/null || true
exit 0
