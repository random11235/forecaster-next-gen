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

/** The text of the transcript at `path`, blank where it is gone; none where it is there but can't be read. */
export async function readTranscript(path: string): Promise<string | undefined> {
  try {
    return (await readIfThere(path)) ?? ''
  } catch {
    return undefined
  }
}

/**
 * The paths of the subagents' transcripts of the session whose transcript is `transcript`, by name; none where it has
 * none. Where their folder can't be listed it is given itself, as the one transcript, which can't be read.
 */
export async function subagentPaths(transcript: string): Promise<string[]> {
  const folder = join(dirname(transcript), basename(transcript, '.jsonl'), 'subagents')
  try {
    const names = await readdir(folder)
    return names
      .filter((name) => /^agent-[^/\\]+\.jsonl$/.test(name))
      .sort()
      .map((name) => join(folder, name))
  } catch (error) {
    const { code } = error as NodeJS.ErrnoException
    return code === 'ENOENT' || code === 'ENOTDIR' ? [] : [folder]
  }
}

/** The subagents' transcripts at `subagentPaths`, each with its worktree; a folder that can't be listed is held. */
export async function subagentsOf(transcript: string): Promise<Subagent[]> {
  const paths = await subagentPaths(transcript)
  return Promise.all(paths.map(async (path) => ({ path, worktree: worktreeOf(await metaOf(path)) })))
}

/** The text of a subagent's meta file; blank where it has none. */
const metaOf = async (path: string): Promise<string | undefined> =>
  path.endsWith('.jsonl') ? readTranscript(path.replace(/\.jsonl$/, '.meta.json')) : undefined

/** The worktree a meta file's text names: held where it is missing, can't be read, isn't a JSON object, or names a worktree but no branch. */
function worktreeOf(text: string | undefined): Subagent['worktree'] {
  if (text === undefined || text === '') return 'held'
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
