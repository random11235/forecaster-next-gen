#!/usr/bin/env bash
# Claude Code's Stop hook (.claude/settings.json). Work on a branch ends committed, pushed and with a PR open (AGENTS.md),
# so a stop on a branch other than main with uncommitted changes, or commits no remote branch holds, is blocked once
# with a reason telling Claude to finish. Claude Code sets stop_hook_active on the stop that follows a block, and that
# one goes through: a turn that stopped to ask the user something ends after one nudge. A session with no GitHub token
# can't push, and the factory's sandbox has none, as the factory pushes for its agent: there the hook stays quiet.
set -uo pipefail

case "$(cat)" in *'"stop_hook_active":true'* | *'"stop_hook_active": true'*) exit 0 ;; esac
gh auth token >/dev/null 2>&1 || exit 0
branch="$(git symbolic-ref --short -q HEAD)" || exit 0
[ "$branch" = main ] && exit 0

left=()
[ -n "$(git status --porcelain)" ] && left+=("uncommitted changes")
unpushed="$(git rev-list --count HEAD --not --remotes)"
if [ "$unpushed" -eq 1 ]; then left+=("1 commit no remote branch holds")
elif [ "$unpushed" -gt 1 ]; then left+=("$unpushed commits no remote branch holds"); fi
[ "${#left[@]}" -eq 0 ] && exit 0

what="${left[0]}"
[ "${#left[@]}" -eq 2 ] && what="$what and ${left[1]}"
printf '{"decision":"block","reason":"This branch has %s. Work on a branch ends committed, pushed and with a PR open (AGENTS.md): commit this session'"'"'s work, push, and open the PR with /pr if none is open. If you stopped to ask the user something, end your turn again: this asks once."}\n' "$what"
