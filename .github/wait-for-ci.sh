#!/usr/bin/env bash
# .github/wait-for-ci.sh <commit> [workflow]: waits for CI (ci.yml, or the
# workflow named), run on a push of that commit, to finish, and succeeds only if
# every run of it passed. The release and the dev image wait on it (ported from
# Mandarin), so nothing reaches an install before every test has passed.
#
# CI red, then re-run to green: re-run the failed job here too, and it finds CI
# green this time. A run of CI started by hand on that commit (Run workflow)
# counts as a push's does: GitHub sometimes sends no push event for a merge
# (item 109's, 2 Dec), and then the only CI of that commit is one started by hand.
set -u
sha=${1:?usage: .github/wait-for-ci.sh <commit> [workflow]}
[[ $sha =~ ^[0-9a-f]{40}$ ]] || { echo "not a full commit id: $sha"; exit 1; }
wf=${2:-ci.yml}
pause=${WAIT_FOR_CI_PAUSE:-10}   # seconds between looks (the tests make it short)

for i in $(seq 1 360); do   # every 10 s, for an hour at most
  # the newest runs, matched here: GitHub's own commit filter can miss a run started by hand
  runs=$(gh run list --workflow "$wf" -L 100 --json headSha,event,status,conclusion,url \
    -q ".[] | select(.headSha == \"$sha\" and (.event == \"push\" or .event == \"workflow_dispatch\")) | \"\\(.status) \\(.conclusion) \\(.url)\"") || runs=""
  if [ -n "$runs" ]; then
    if ! grep -qv '^completed ' <<<"$runs"; then
      echo "$runs"
      if grep -qv '^completed success ' <<<"$runs"; then
        echo "$wf didn't pass on $sha: nothing is published"
        exit 1
      fi
      echo "$wf passed on $sha"
      exit 0
    fi
  elif [ "$i" -gt 60 ]; then
    echo "No $wf run on $sha after 10 minutes"
    exit 1
  fi
  sleep "$pause"
done
echo "$wf on $sha still not finished after an hour"
exit 1
