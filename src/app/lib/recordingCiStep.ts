import { escapeHtml } from '../html.js'
import type { CiStep } from './ciRecorder.js'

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
    # Optional: the issue this job works on. Otherwise the pull request's branch names it.
    FORECASTER_ISSUE: ''
  run: |
    recorder="$RUNNER_TEMP/${CI_RECORDER_ASSET}"
    if ! curl -fsSL --retry 3 -o "$recorder" ${url}; then
      ${warn('The recorder couldn’t be downloaded, so nothing was recorded.')}; exit 0
    fi
    if ! echo "${sha256}  $recorder" | shasum -a 256 -c --status; then
      ${warn('The recorder didn’t match its sha256, so it wasn’t run.')}; exit 0
    fi
    node "$recorder" || ${warn('The recorder stopped before it finished.')}`
}

/**
 * The step: where CI has recorded, one status line, when it last did; otherwise the step to paste, where this copy of
 * the app can say which release it is; or, for a copy built from no repo, where to get it.
 */
export function ciStepSaid(step: CiStep | undefined, ciLast: string | undefined): string {
  if (ciLast !== undefined) return `<p class="recording-on">CI last recorded on ${escapeHtml(`${ciLast.slice(0, 10)} ${ciLast.slice(11, 16)} UTC`)}.</p>`
  if (step === undefined) {
    return '<p>The step comes with a released Forecaster app: this copy wasn’t built from a GitHub repo’s release, so it can’t name the recorder to download.</p>'
  }
  const { repo, version } = step
  const checks = `gh release verify-asset v${version} ${CI_RECORDER_ASSET} --repo ${repo}
gh attestation verify ${CI_RECORDER_ASSET} --repo ${repo} --signer-workflow ${repo}/.github/workflows/ci.yml`
  return `<p>Agents that run in GitHub Actions leave transcripts on the runner, not on this computer. Paste this step after your agent’s step, and each CI run’s usage is posted to its ticket as one comment per ticket, as this computer’s are.</p>
        <p>It downloads the recorder from Forecaster’s ${code(`v${version}`)} release and runs it only if it matches the sha256 written here. It reads the ticket from the turn’s branch, else ${code('FORECASTER_ISSUE')}, else the pull request’s branch, and posts with the job’s own token. Lines that name no ticket are counted in the step’s log and go with the runner. It never fails the build: whatever goes wrong is a warning.</p>
        <p class="hint">The sha256 is that of the recorder this copy of the app ships. A copy built from a checkout ahead of its release ships one the release doesn’t have, and the step then only warns: copy the step from a released app.</p>
        <figure aria-label="The CI step"><pre><code>${escapeHtml(ciStepYaml(step))}</code></pre></figure>
        <p class="hint">Optional: check the recorder yourself before you paste the step, with GitHub’s CLI. The first checks it is the release’s own, unchanged since it was published; the second that Forecaster’s release workflow built it.</p>
        <figure aria-label="Optional checks"><pre><code>${escapeHtml(checks)}</code></pre></figure>`
}

const code = (text: string): string => `<code>${escapeHtml(text)}</code>`
