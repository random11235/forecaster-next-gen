#!/usr/bin/env bash
# Claude Code's SessionStart hook for a compaction (.claude/settings.json, matcher `compact`). A compaction replaces an
# EA session's conversation with a summary, and the summary drops things: over four days in December 2026 the EA lost
# what it owed the owner and stopped reading its wiki. So after each compaction of a session that ran /ea, this prints
# the wiki's owed page and index, which Claude Code adds to the session's context, with how many times the session has
# compacted; from the second time it tells the EA to offer the owner a new session. Claude Code takes 10,000 characters
# from a hook, so the owed page comes first and the index is cut to what is left. Any other session gets nothing, and
# so does one whose transcript can't be read: the hook never fails a session's start.
set -uo pipefail

LIMIT=9900
input="$(cat)"
transcript="$(printf '%s' "$input" | sed -n 's/.*"transcript_path" *: *"\([^"]*\)".*/\1/p')"
[ -n "$transcript" ] && [ -r "$transcript" ] || exit 0
grep -q -F '<command-name>/ea</command-name>' "$transcript" || exit 0

wiki="${CLAUDE_PROJECT_DIR:-$PWD}/.claude/ea-wiki"
[ -r "$wiki/index.md" ] || exit 0
count="$(grep -c -F '"subtype":"compact_boundary"' "$transcript")"
times="$count times"
[ "$count" -eq 1 ] && times="1 time"

out="This EA session has compacted $times. The summary above may have dropped what you owe the user, so the wiki's owed page and index follow as they are on disk: trust them over the summary, and read the pages the index points to before a decision or a brief."
[ "$count" -ge 2 ] && out="$out Once owed.md holds everything still owed, offer the user a new session: it starts small and reads the wiki."
if [ -r "$wiki/owed.md" ]; then
  out="$out"$'\n\n'"--- .claude/ea-wiki/owed.md ---"$'\n'"$(head -c 6000 "$wiki/owed.md")"
else
  out="$out"$'\n\n'"The wiki has no owed.md: write it now, from the summary's pending items."
fi
out="$out"$'\n\n'"--- .claude/ea-wiki/index.md ---"$'\n'
index="$(cat "$wiki/index.md")"
cut=$'\n'"(index.md is cut here: read the file for the rest.)"
room=$((LIMIT - ${#out}))
if [ "${#index}" -gt "$room" ]; then
  index="${index:0:$((room - ${#cut}))}$cut"
fi
printf '%s%s\n' "$out" "$index"
