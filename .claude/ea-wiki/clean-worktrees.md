# Clean worktrees as you go

On 2026-12-19, Ralph asked the EA to remove stale worktrees as it goes, without asking him first. This overrides the AGENTS.md rule to ask before removing a worktree with uncommitted work. The EA still checks what the uncommitted work is, and keeps anything that isn't disposable.

On 2026-12-19 the EA removed four worktrees whose branches were merged or gone: `agent-572`, `spec-399`, `ProjectForecaster-469` and the recording-hook research worktree. The only uncommitted changes were a reordered `skills-lock.json` in two of them. (For a different change to that file on 2026-12-24, a rollback by a stale editor buffer in the main checkout, see [skills-lock-rollback](skills-lock-rollback.md).) It left `pf-proto-494` in place while a subagent was reading it.

On 2026-12-23 the EA left the worktree `ci-pin-actions-by-sha` in place: it held the only copy of the unpushed commit `b2b196dd`. See [ticketless-work](ticketless-work.md). (Superseded on 2026-12-24: the branch merged as [PR #655](https://github.com/random11235/forecaster-next-gen/pull/655), and the EA removed the worktree and the local branch that day.)

On 2026-12-29 the EA removed the worktree `prototype-623-mcp-server` under this preference. It was clean, and its branch, `prototype/623-mcp-server`, equalled `origin`'s at `random11235/forecaster-next-gen@70c37e30`. The EA kept the branch, locally and on `origin`. See [mcp-prototype](mcp-prototype.md).

Related: [index](index.md), [mcp-prototype](mcp-prototype.md), [ticketless-work](ticketless-work.md), [skills-lock-rollback](skills-lock-rollback.md).
