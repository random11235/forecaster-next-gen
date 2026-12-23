// The CI recorder (spec #489, "The CI step"; #609): the step a team pastes after its agent's step in GitHub Actions
// runs it, once downloaded from a release and checked against the sha256 the Recording usage page wrote into the step.
// It records the runner's Claude Code sessions through recording/'s entry point alone, into a temporary folder it
// removes as it ends, then posts each ticket's lines as one usage comment stamped `ci`, with the job's token. A line
// naming no ticket is never posted: it goes with the runner, and the log gives only their count. `npm run build`
// bundles it as dist/ciRecorder.js, which runs with Node alone; each release ships it as forecaster-ci-recorder.mjs.
//
//   GITHUB_TOKEN=… FORECASTER_ISSUE=214 node forecaster-ci-recorder.mjs
//
// It reads, from its environment: GITHUB_REPOSITORY (the repo the job runs in, and posts to), GITHUB_TOKEN (the job's
// token, which needs `issues: write`), FORECASTER_ISSUE (the step's `issue` input, optional), GITHUB_HEAD_REF (a pull
// request's branch), CLAUDE_CONFIG_DIR (where Claude Code's folder is, unless it is ~/.claude) and RUNNER_TEMP.
// It never fails the build: whatever goes wrong is a warning, and it exits 0. A public repo's log is public, so a
// warning names no file, session or error message, which can hold a path or a session's id: only a count or error code.
import { mkdtemp, rm } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { recordCi, type Transport } from '../src/recording/recording.ts'

type Env = Readonly<Record<string, string | undefined>>

/** A line for the job's log: GitHub Actions shows one opening `::warning::` as a warning, and fails nothing for it. */
const warning = (text: string): string => `::warning title=Forecaster CI recorder::${text}`

/**
 * Records the job's sessions and posts their tickets' usage, as `env` names them; each line it says is given to `log`.
 * Never rejects, whatever goes wrong.
 */
export async function ciRecorder(
  env: Env,
  log: (line: string) => void,
  { home = homedir(), now = () => new Date().toISOString(), transport }: { home?: string; now?: () => string; transport?: Transport } = {},
): Promise<void> {
  const repo = env.GITHUB_REPOSITORY ?? ''
  const token = env.GITHUB_TOKEN ?? ''
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo))
    return log(warning('Nothing was recorded, because GITHUB_REPOSITORY doesn’t name a repo. Run this step in GitHub Actions.'))
  if (token === '') return log(warning('Nothing was recorded, because the step has no GITHUB_TOKEN. Set it to ${{ github.token }} in the step’s env.'))
  let folder: string | undefined
  try {
    folder = await mkdtemp(join(env.RUNNER_TEMP || tmpdir(), 'forecaster-ci-'))
    const done = await recordCi(
      { folder, clock: { now }, ...(transport && { transport }) },
      {
        projects: join(env.CLAUDE_CONFIG_DIR || join(home, '.claude'), 'projects'),
        repo,
        token,
        ...(env.FORECASTER_ISSUE !== undefined && { issue: env.FORECASTER_ISSUE }),
        ...(env.GITHUB_HEAD_REF !== undefined && { headRef: env.GITHUB_HEAD_REF }),
      },
    )
    if (done.status === 'busy') return log(warning('Nothing was recorded, because another recorder was using the job’s temporary folder.'))
    if (done.status === 'stopped') return log(warning('Nothing was recorded, because a file in the job’s temporary folder can’t be read.'))
    log(
      `Forecaster recorded ${count(done.written, 'line')} from this job’s Claude Code sessions, and posted ${count(done.posted, 'usage comment')} to their tickets.`,
    )
    if (done.noTicket > 0) log(`${count(done.noTicket, 'line')} had no ticket, so ${done.noTicket === 1 ? 'it wasn’t' : 'they weren’t'} posted.`)
    if (done.unread !== undefined) {
      log(warning(`${count(done.unread, 'session file')} couldn’t be read, so ${done.unread === 1 ? 'its' : 'their'} usage wasn’t recorded.`))
    }
    if (done.unposted > 0) {
      log(warning(`${count(done.unposted, 'usage comment')} didn’t post. Check that the job has issues: write, and that the tickets are issues in this repo.`))
    }
  } catch (error) {
    const { code } = Object(error) as { code?: unknown }
    log(warning(`Something went wrong${typeof code === 'string' && /^[A-Z][A-Z0-9_]*$/.test(code) ? ` (${code})` : ''}, so nothing more was recorded.`))
  } finally {
    // the job's ledger goes with it, its lines naming no ticket among them: nothing before a team store reads them
    if (folder !== undefined) await rm(folder, { recursive: true, force: true }).catch(() => undefined)
  }
}

const count = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await ciRecorder(process.env, (line) => console.log(line))
  process.exit(0)
}
