#!/usr/bin/env bash
# The sandbox the factory checks code in, its one definition (#670): bwrap with only the checkout writable; the
# environment cleared; /home (the runner's actions, its temp dir with the step command files), the runner's own
# directory, /run (docker's socket) and the runner's processes out of sight; and no new privileges, so no sudo.
#   checkSandbox.sh check          INSTALL_COMMAND, then CHECK_COMMAND, which runs a second time if it fails, so one
#                                  flaky test fails nothing
#   checkSandbox.sh run <command>  that command, through `sh -c`
# factory.yml's `check` job runs it on a ticket's commits, from a copy of the default branch's kept out of the checkout,
# which those commits could change; factory-smoke.yml's `check` job runs it on the default branch itself. Both on
# ubuntu-24.04 after factory/actions/sandbox, with Node at /opt/node. Reads GITHUB_WORKSPACE, the checkout, and
# CHECK_BASE, the ref `npm run check:static` diffs from. factory/test/checkSandbox.test.ts runs it on a stand-in bwrap
# and, through SANDBOX_PROC, a stand-in /proc.
set -eu

fail() {
  echo "::error::$1" >&2
  exit 1
}

mode=${1-}
case "$mode" in
  check)
    [ -n "${INSTALL_COMMAND-}" ] && [ -n "${CHECK_COMMAND-}" ] || fail 'INSTALL_COMMAND or CHECK_COMMAND is not set'
    command="$INSTALL_COMMAND && { { $CHECK_COMMAND; } || { echo '::warning::The check failed once, so it runs a second time before the job fails'; $CHECK_COMMAND; }; }"
    ;;
  run)
    command=${2-}
    [ -n "$command" ] || fail 'usage: checkSandbox.sh run <command>'
    ;;
  *) fail 'usage: checkSandbox.sh check | checkSandbox.sh run <command>' ;;
esac
[ -n "${GITHUB_WORKSPACE-}" ] && [ -n "${CHECK_BASE-}" ] || fail 'GITHUB_WORKSPACE or CHECK_BASE is not set'

# The runner's own directory: Runner.Worker, the step's shell's parent, is in its bin/, wherever the image puts it.
# Without it there is nothing to hide the runner behind, so no sandbox starts.
proc=${SANDBOX_PROC:-/proc}
pid=$PPID
runner=
while [ -n "$pid" ] && [ "$pid" -gt 1 ]; do
  exe=$(readlink -f "$proc/$pid/exe" 2> /dev/null || true)
  case "$exe" in
    */bin/Runner.Worker)
      runner=${exe%/bin/Runner.Worker}
      break
      ;;
  esac
  pid=$(sed -n 's/^PPid:[[:space:]]*//p' "$proc/$pid/status" 2> /dev/null || true)
done
[ -n "$runner" ] || fail "No Runner.Worker among this step's ancestors, so the runner's directory can't be hidden and nothing runs"

exec bwrap --die-with-parent --unshare-all --share-net --clearenv \
  --ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --dir /tmp/home \
  --tmpfs /home --tmpfs /run --ro-bind-try /run/systemd/resolve /run/systemd/resolve \
  --tmpfs "$runner" \
  --bind "$GITHUB_WORKSPACE" "$GITHUB_WORKSPACE" --chdir "$GITHUB_WORKSPACE" \
  --setenv HOME /tmp/home --setenv PATH /opt/node/bin:/usr/bin:/bin --setenv CI true --setenv CHECK_BASE "$CHECK_BASE" \
  sh -c "$command"
