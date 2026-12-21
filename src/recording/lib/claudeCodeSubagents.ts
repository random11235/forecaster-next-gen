import { readdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { readIfThere } from './folder.js'

// Claude Code's subagent transcripts (ADR 0010, as #596 proposes to amend it): `<session>/subagents/agent-<id>.jsonl`
// beside the session's transcript, each with `agent-<id>.meta.json`, of which only `worktreeBranch`, `worktreePath` and
// `spawnedWithWorktree` are read. A meta file that can't tell whether the subagent ran in a worktree, or on which
// branch, holds all its turns: they wait for a later read, never guessed onto the session's ticket.

/** A subagent's transcript, and the branch of the worktree it ran in: none where it named no worktree; held, where its meta file can't tell. */
export type Subagent = { path: string; worktree: { branch: string | undefined } | 'held' }

/** Whether `path` is a subagent's transcript, `<session>/subagents/agent-<id>.jsonl`, not a session's own. */
export const isSubagentTranscript = (path: string): boolean => /[/\\]subagents[/\\]agent-[^/\\]+\.jsonl$/.test(path)

/** The subagents' transcripts of the session whose transcript is `transcript`, by name; none where it has none. */
export async function subagentsOf(transcript: string): Promise<Subagent[]> {
  const folder = join(dirname(transcript), basename(transcript, '.jsonl'), 'subagents')
  let names: string[]
  try {
    names = await readdir(folder)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
  const files = names.filter((name) => /^agent-[^/\\]+\.jsonl$/.test(name)).sort()
  return Promise.all(
    files.map(async (name) => {
      const path = join(folder, name)
      return { path, worktree: worktreeOf(await readIfThere(path.replace(/\.jsonl$/, '.meta.json'))) }
    }),
  )
}

/** The worktree a meta file's text names: held where it is missing, isn't a JSON object, or names a worktree but no branch. */
function worktreeOf(text: string | undefined): Subagent['worktree'] {
  if (text === undefined) return 'held'
  let meta: unknown
  try {
    meta = JSON.parse(text)
  } catch {
    return 'held'
  }
  if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) return 'held'
  const { worktreeBranch, worktreePath, spawnedWithWorktree } = meta as Record<string, unknown>
  if (typeof worktreeBranch === 'string' && worktreeBranch !== '') return { branch: worktreeBranch }
  const namesWorktree = spawnedWithWorktree === true || worktreePath !== undefined || worktreeBranch !== undefined
  return namesWorktree ? 'held' : { branch: undefined }
}
