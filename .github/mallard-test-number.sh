#!/usr/bin/env bash
# .github/mallard-test-number.sh <mallardBase> [<published code>]: the next Mallard test build's number (mallard.yml) —
# one up from the published test build of the same base (code base*1000+N), else 1 (a new base, or nothing published).
# Fails (with why) when that would not install over what is out: the published build is of a later base, or N would
# reach the release's 999.
set -euo pipefail
base=$1 code=${2:-}
lo=$(( base * 1000 ))
if [ -z "$code" ] || [ "$code" -le "$lo" ]; then echo 1; exit 0; fi
if [ "$code" -ge $(( lo + 999 )) ]; then
  echo "the published test build ($code) is above mallardBase $base's builds: raise mallardBase in android/app/build.gradle.kts"; exit 1
fi
n=$(( code - lo + 1 ))
if [ "$n" -gt 998 ]; then echo "mallardBase $base has had 998 test builds: raise it in android/app/build.gradle.kts"; exit 1; fi
echo "$n"
