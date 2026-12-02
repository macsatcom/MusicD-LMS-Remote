#!/usr/bin/env bash
# .github/mallard-notes.sh [all] < changelog-lines: the notes Mallard's update offer shows (mallard.json's "notes").
# The changelog's entries ("- Added - …"), only those that name Mallard unless "all" (a Mallard release's own section
# is all Mallard), as many WHOLE entries as fit in 1200 characters, never one cut mid-sentence. An entry wrapped onto
# indented lines is joined back into one (v0.7.0's offer showed each entry's first line only; lib/mallardnotes.test.js).
set -euo pipefail
awk -v all="${1:-}" '
  function flush() {
    if (cur != "" && !full && (all == "all" || tolower(cur) ~ /mallard/)) {
      if (n + length(cur) + 1 > 1200) full = 1
      else { out = out (n ? "\n" : "") cur; n += length(cur) + 1 }
    }
    cur = ""
  }
  /^- / { flush(); cur = $0; next }
  /^[ \t]+[^ \t]/ && cur != "" { sub(/^[ \t]+/, ""); cur = cur " " $0; next }
  { flush() }
  END { flush(); if (n) print out }'
