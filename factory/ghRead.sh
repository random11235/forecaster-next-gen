#!/usr/bin/env bash
# A read from GitHub that rides out a transient error (#479): `factory/ghRead.sh <gh's arguments>` runs `gh` with them
# unchanged, up to three times, 5s then 15s apart, while it fails with an HTTP 5xx or a network error. A success gives
# its own output only, once. Any other failure (a 4xx, a --jq error, bad arguments), and the last try's, ends it as gh
# did: its stdout, its stderr and its exit status, so a caller that reads a 404 as "not a collaborator" still can.
# Never a write: retrying one could make it twice. .github/workflows/factory.yml calls it as "$GH_READ";
# factory/test/ghReadCalls.test.ts pins that every read there goes through it, and no write does.
set -u

# What gh's stderr says on a transient failure, its one definition. EOF only as a request's error (`Get "<url>": EOF`):
# a --jq parse error ends in "unexpected EOF" too.
transient='HTTP 5[0-9][0-9]|connection reset|connection refused|timeout|timed out|network is unreachable|no such host|server misbehaving|name resolution|": (unexpected )?EOF$'
delays=(5 15)
out=$(mktemp)
err=$(mktemp)
trap 'rm -f "$out" "$err"' EXIT

for try in 1 2 3; do
  gh "$@" > "$out" 2> "$err"
  status=$?
  if [ "$status" -eq 0 ] || [ "$try" -eq 3 ] || ! grep -qiE "$transient" "$err"; then
    cat "$out"
    cat "$err" >&2
    exit "$status"
  fi
  delay=${delays[try - 1]}
  echo "::warning::gh ${1-} failed on try $try of 3 ($(head -n 1 "$err")); trying again in ${delay}s" >&2
  sleep "$delay"
done
