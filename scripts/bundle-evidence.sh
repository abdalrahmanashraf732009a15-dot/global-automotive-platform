#!/usr/bin/env bash
# Bundle the evidence for one commit: what the commit is, what the gates said, and
# the reports the repository already keeps.
#
# Order 004, phase 10. Used in two places, from the same file:
#   - locally, before a push:            scripts/bundle-evidence.sh
#   - in .github/workflows/evidence.yml: scripts/bundle-evidence.sh evidence
#     with EVIDENCE_LOG_DIRS pointing at the downloaded verify logs.
#
# A missing command or a missing log is written into the bundle, never treated as
# a failure: a bundle that says what it could not read is useful, a script that
# stops halfway is not.
#
# Usage:
#   scripts/bundle-evidence.sh [output-root]        default: evidence
#
# Environment:
#   EVIDENCE_LOG_DIRS  colon-separated directories of gate logs   default: logs:evidence/verify
#   EVIDENCE_REPORTS   directory of reports to copy               default: docs/reports
#   EVIDENCE_STAMP     bundle folder name                         default: UTC timestamp
#   MEASURED_SHA       the commit a CI run measured, when it is not HEAD
set -uo pipefail

OUT_ROOT=${1:-evidence}
LOG_DIRS=${EVIDENCE_LOG_DIRS:-logs:evidence/verify}
REPORTS_DIR=${EVIDENCE_REPORTS:-docs/reports}
STAMP=${EVIDENCE_STAMP:-$(date -u +%Y-%m-%dT%H%M%SZ)}
MEASURED_SHA=${MEASURED_SHA:-}

BUNDLE_DIR="$OUT_ROOT/bundle/$STAMP"
ARCHIVE="$OUT_ROOT/bundle/evidence-$STAMP.tar.gz"

have() { command -v "$1" >/dev/null 2>&1; }

if ! mkdir -p "$BUNDLE_DIR/gates" "$BUNDLE_DIR/reports"; then
  echo "cannot create $BUNDLE_DIR; nothing was bundled" >&2
  exit 1
fi

# What this bundle is about.
commit_file="$BUNDLE_DIR/commit.txt"
{
  echo "bundle: $STAMP"
  echo "host: $(uname -srm 2>/dev/null || echo unknown)"
  echo
  if have git; then
    echo "HEAD: $(git rev-parse HEAD 2>/dev/null || echo '(no HEAD: not a git checkout)')"
    echo "branch: $(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '(unknown)')"
    if [ -n "$MEASURED_SHA" ]; then
      echo "measured commit (CI): $MEASURED_SHA"
    fi
    echo
    echo "--- git status --porcelain ---"
    git status --porcelain 2>/dev/null || echo "(git status failed)"
    echo
    echo "--- git log --oneline -20 ---"
    git log --oneline -20 2>/dev/null || echo "(git log failed)"
  else
    echo "git is not available in this environment; no commit information was collected."
  fi
} >"$commit_file" 2>&1

# The gate logs, one subfolder per source directory.
IFS=':' read -r -a dirs <<<"$LOG_DIRS"
for dir in "${dirs[@]}"; do
  [ -n "$dir" ] || continue
  if [ -d "$dir" ]; then
    target="$BUNDLE_DIR/gates/$(printf '%s' "$dir" | tr '/ ' '__')"
    mkdir -p "$target"
    if ! cp -R "$dir/." "$target/" 2>/dev/null; then
      echo "$dir: copied nothing (copy failed)" >"$target/COPY-FAILED.txt"
    fi
  else
    missing="${missing:-}${dir} was not found, so no logs came from it.\n"
  fi
done
if [ -n "${missing:-}" ]; then
  printf '%b' "$missing" >"$BUNDLE_DIR/gates/MISSING.txt"
fi

# The reports the repository already keeps.
if [ -d "$REPORTS_DIR" ]; then
  cp -R "$REPORTS_DIR/." "$BUNDLE_DIR/reports/" 2>/dev/null ||
    echo "$REPORTS_DIR: copied nothing (copy failed)" >"$BUNDLE_DIR/reports/COPY-FAILED.txt"
else
  echo "$REPORTS_DIR was not found; the bundle carries no reports." >"$BUNDLE_DIR/reports/MISSING.txt"
fi

# A manifest a reader can scan without unpacking anything.
{
  echo "# Evidence bundle $STAMP"
  echo
  if have git; then
    echo "- HEAD: \`$(git rev-parse HEAD 2>/dev/null || echo unknown)\`"
    echo "- branch: \`$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)\`"
  else
    echo "- git: not available"
  fi
  [ -n "$MEASURED_SHA" ] && echo "- measured commit (CI): \`$MEASURED_SHA\`"
  echo
  echo "## Gate results"
  echo
  status_files=$(find "$BUNDLE_DIR/gates" -name 'status.tsv' -type f 2>/dev/null)
  if [ -n "$status_files" ]; then
    echo '```text'
    # shellcheck disable=SC2086
    cat $status_files
    echo '```'
  else
    echo "No status.tsv was found in the logs, so the bundle records logs without a pass/fail table."
  fi
  echo
  echo "## Contents"
  echo
  echo '```text'
  if have find; then
    find "$BUNDLE_DIR" -type f -printf '%10s  %P\n' 2>/dev/null | sort -k2 ||
      find "$BUNDLE_DIR" -type f 2>/dev/null | sort
  else
    echo "find is not available; the archive listing below is the contents."
  fi
  echo '```'
} >"$BUNDLE_DIR/MANIFEST.md"

if have tar; then
  if tar -czf "$ARCHIVE" -C "$OUT_ROOT/bundle" "$STAMP"; then
    echo "bundle: $BUNDLE_DIR"
    echo "archive: $ARCHIVE ($(wc -c <"$ARCHIVE" | tr -d ' ') bytes)"
  else
    echo "tar failed; the folder is still the bundle: $BUNDLE_DIR" >&2
  fi
else
  echo "tar is not available; the folder is the bundle: $BUNDLE_DIR"
fi

exit 0
