# Clean worktrees as you go

On 2026-12-19, Ralph asked the EA to remove stale worktrees as it goes, without asking him first. This overrides the AGENTS.md rule to ask before removing a worktree with uncommitted work. The EA still checks what the uncommitted work is, and keeps anything that isn't disposable.

On 2026-12-19 the EA removed four worktrees whose branches were merged or gone: `agent-572`, `spec-399`, `ProjectForecaster-469` and the recording-hook research worktree. The only uncommitted changes were a reordered `skills-lock.json` in two of them. It left `pf-proto-494` in place while a subagent was reading it.

Related: [index](index.md).
