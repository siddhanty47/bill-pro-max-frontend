#!/usr/bin/env bash
# Lists the files (or the patch) a review covers. Run from the repo root.
#
#   diff-files.sh                 local: staged + unstaged + untracked vs HEAD
#   diff-files.sh --base main     branch: <base>...HEAD (merge-base diff)
#   diff-files.sh --pr 61         GitHub PR (needs gh)
#   add --patch to print the unified diff instead of file names
set -euo pipefail

mode=local
ref=""
patch=0
while [ $# -gt 0 ]; do
  case "$1" in
    --pr) mode=pr; ref="${2:?--pr needs a number}"; shift 2 ;;
    --base) mode=base; ref="${2:?--base needs a ref}"; shift 2 ;;
    --patch) patch=1; shift ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done

case "$mode" in
  pr)
    if [ "$patch" = 1 ]; then gh pr diff "$ref" --patch; else gh pr diff "$ref" --name-only; fi
    ;;
  base)
    if ! git rev-parse --verify --quiet "$ref" >/dev/null; then
      git fetch --quiet origin "$ref" 2>/dev/null || true
      ref="origin/$ref"
    fi
    if [ "$patch" = 1 ]; then git diff "$ref"...HEAD; else git diff --name-only "$ref"...HEAD; fi
    ;;
  local)
    if [ "$patch" = 1 ]; then
      git diff HEAD
      git ls-files --others --exclude-standard | while IFS= read -r f; do
        git diff --no-index -- /dev/null "$f" || true
      done
    else
      { git diff --name-only HEAD; git ls-files --others --exclude-standard; } | sort -u
    fi
    ;;
esac
