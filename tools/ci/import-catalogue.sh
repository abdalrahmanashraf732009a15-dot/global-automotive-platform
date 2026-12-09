#!/usr/bin/env bash
# Fill the catalogue the way the product does: every batch in data/batches, through the manifest
# it was reviewed with. Nothing here is a fixture — the importer reads data/vehicles and writes
# PostgreSQL, which is the only source the API and the web app read.
#
#   tools/ci/import-catalogue.sh new    # a fresh database: every batch must insert rows
#   tools/ci/import-catalogue.sh noop   # a filled database: every batch must change nothing
#
# Every batch is named by its manifest, so a file edited after review fails here instead of
# importing quietly.
set -euo pipefail

mode="${1:-new}"
importer="packages/db/node_modules/.bin/tsx"

shopt -s nullglob
manifests=(data/batches/*.json)
if [ "${#manifests[@]}" -eq 0 ]; then
  echo "::error::no batch manifests in data/batches, so there is nothing to import"
  exit 1
fi

mkdir -p /tmp/import
for manifest in "${manifests[@]}"; do
  batch="$(basename "$manifest" .json)"
  "$importer" packages/db/src/dataset/import.ts --batch "$batch" > "/tmp/import/$batch.json"
  cat "/tmp/import/$batch.json"
  if [ "$mode" = "noop" ]; then
    jq -e '.rejected == 0 and .inserted == 0 and .updated == 0 and .unchanged > 0' \
      "/tmp/import/$batch.json" > /dev/null || {
      echo "::error::the second import of $batch was not a no-op"; exit 1; }
  else
    jq -e '.rejected == 0 and .inserted > 0' "/tmp/import/$batch.json" > /dev/null || {
      echo "::error::$batch did not import cleanly"; exit 1; }
  fi
done

echo "imported ${#manifests[@]} batches ($mode)"
