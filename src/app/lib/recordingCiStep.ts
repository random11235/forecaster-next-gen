import { escapeHtml } from '../html.js'
import type { CiStep } from './ciRecorder.js'
import { closed, code, copyable, shownAt } from './recordingParts.js'

// Write CI runs' usage to their tickets (spec #489, "The CI step"; #609): the GitHub Actions step a team pastes after
// its agent's step, until CI records; then one status line, read from the `ci` stamp on the usage comments the step
// posts. The step downloads the CI recorder from the release this copy of the app is, pinned by its version, and checks
// it against the sha256 written into the step here, of the recorder this copy ships, never fetched at run time: each
// release uploads the same built file. It needs Node and curl, both on GitHub's runners, and never `gh`.

/** The release asset the CI recorder ships as. */
export const CI_RECORDER_ASSET = 'forecaster-ci-recorder.mjs'

/** The step, as pasted into a workflow after the agent's step. */
export function ciStepYaml({ repo, version, sha256 }: CiStep): string {
  const url = `https://github.com/${repo}/releases/download/v${version}/${CI_RECORDER_ASSET}`
  const warn = (said: string) => `echo "::warning title=Forecaster CI recorder::${said}"`
  return `# After your agent's step, in a job with
#   permissions:
#     issues: write
- name: Write this run's Claude Code usage to its ticket (Forecaster v${version})
  if: always()
  continue-on-error: true
  shell: bash
  env:
    GITHUB_TOKEN: \${{ github.token }}
    # Optional: the issue this job works on. If it's blank, the pull request's branch names it.
    FORECASTER_ISSUE: ''
  run: |
    recorder="$RUNNER_TEMP/${CI_RECORDER_ASSET}"
    if ! curl -fsSL --retry 3 -o "$recorder" ${url}; then
      ${warn('Nothing was recorded, because the recorder couldn’t be downloaded.')}; exit 0
    fi
    if ! echo "${sha256}  $recorder" | shasum -a 256 -c --status; then
      ${warn('The recorder didn’t match its sha256, so it wasn’t run.')}; exit 0
    fi
    node "$recorder" || ${warn('The recorder stopped before it finished.')}`
}

/** The line that opens the step. */
const CI_SUMMARY = 'Write CI runs’ usage to their tickets'

/**
 * The step: where CI has recorded, one status line, when it last did; otherwise, closed, the step to paste, where this
 * copy of the app can say which release it is; or, for a copy built from no repo, where to get it.
 */
export function ciStepSaid(step: CiStep | undefined, ciLast: string | undefined): string {
  if (ciLast !== undefined) return `      <p class="recording-line">CI last recorded on ${escapeHtml(shownAt(ciLast))}.</p>`
  if (step === undefined) {
    return closed(
      CI_SUMMARY,
      '<p>You need a released Forecaster app to get this step. This copy wasn’t built from a GitHub repo’s release, so it can’t name the recorder to download.</p>',
    )
  }
  const { repo, version } = step
  const checks = `gh release verify-asset v${version} ${CI_RECORDER_ASSET} --repo ${repo}
gh attestation verify ${CI_RECORDER_ASSET} --repo ${repo} --signer-workflow ${repo}/.github/workflows/ci.yml`
  return closed(
    CI_SUMMARY,
    `<p>Paste this step after your agent’s step in GitHub Actions, and each run’s usage is posted to its ticket. Forecaster can’t record those runs itself, because their transcripts stay on the runner.</p>
        ${copyable('The CI step', ciStepYaml(step))}
        <p>The step never fails the build. If something goes wrong, it only warns. It takes the ticket from the turn’s branch. If that names none, it uses ${code('FORECASTER_ISSUE')}, then the pull request’s branch. It posts with the job’s own token. Usage that names no ticket isn’t posted or kept, but the step’s log counts it.</p>
        <p>The step downloads the recorder from Forecaster’s ${code(`v${version}`)} release, and runs it only if its sha256 matches the one written here. That sha256 is for the recorder that came with this app. If you built this app from a checkout ahead of its release, the two may not match, and then the step only warns. In that case, copy the step from a released app.</p>
        <p>Optional: check the recorder yourself with GitHub’s CLI. The first command checks that it is the release’s own file, unchanged since it was published. The second checks that Forecaster’s release workflow built it.</p>
        ${copyable('Optional checks', checks)}`,
  )
}
