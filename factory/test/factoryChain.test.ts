import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// What factory.yml does when a spec's ticket fails, pinned on the workflow's text: its shell runs only on GitHub's
// runners, where a real run checks it. On spec #489 about 37 of the 44 hours from label to PR were stalls: a flaky
// test failed one ticket's check and stopped the chain for 16 hours.
const lines = readFileSync(new URL('../../.github/workflows/factory.yml', import.meta.url), 'utf8').split('\n')

/** One job of the workflow's text, from its key to the next job's. */
const job = (name: string): string => {
  const start = lines.indexOf(`  ${name}:`)
  const end = lines.findIndex((line, at) => at > start && /^ {2}[a-z-]+:/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join('\n')
}

test('the check runs a second time when it fails, saying so, before the ticket is parked', () => {
  const sandbox = readFileSync(new URL('../checkSandbox.sh', import.meta.url), 'utf8')

  expect(job('check')).toContain('checkSandbox.sh" check\n')
  expect(sandbox).toContain("{ $CHECK_COMMAND; } || { echo '::warning::")
  expect(sandbox.match(/\$CHECK_COMMAND; \}/g)).toHaveLength(2)
})

test("park starts the spec's next run only when the failure was the ticket's own and spec/<n> is unchanged", () => {
  const park = job('park')

  expect(park).toMatch(/if \[ -n "\$SPEC" \] && \[ "\$own" = true \] && \[ "\$commits" = no \]; then\n\s+echo "on=true" >> "\$GITHUB_OUTPUT"/)
  expect(park).toMatch(
    /if: steps\.park\.outputs\.on == 'true'\n[^]*gh workflow run factory\.yml --repo "\$REPO" --ref "\$BASE" -f issue="\$SPEC" -f hop="\$\(\(HOP \+ 1\)\)"/,
  )
})

test("a failure that isn't the ticket's own stops the chain: a tampered bundle, a cancelled or crashed build, a usage limit", () => {
  const own = /own=false\n[^]*?\n {10}fi\n/.exec(job('park'))?.[0] ?? ''

  expect(own).toContain('[ "$TAMPERED" != true ] && [ "$START_RESULT" = success ] && [ "$BUILD" != cancelled ]')
  expect(own).toContain('no-commits | dirty | budget | idle-timeout) own=true ;;')
  expect(own).not.toMatch(/\berror\b|unbuildable\)/)
})

test('the spec is told which it was: parked and building on, or parked and stopped', () => {
  const park = job('park')

  expect(park).toContain("The factory parked #$TICKET, as $why, and builds on with the tickets it doesn't block")
  expect(park).toContain('The factory stopped building this spec: it parked #$TICKET, as $why')
})

// #693: run 52659539995 finished #684, recorded `built`, and lost its commits to the agent step's timeout half a second
// later: the bundle's `if` had no status function, so the failed step skipped it, and `check` and `publish` with it
test("a failed or timed-out agent step doesn't fail the build job: the handover it recorded decides what is bundled", () => {
  const build = job('build')
  const agent = /- name: Build the ticket in the sandbox\n[^]*?\n {8}run: node factory\/factoryBuild\.ts\n/.exec(build)?.[0] ?? ''
  const after = build.slice(build.indexOf(agent) + agent.length)
  const taken = "steps.hand.outputs.to == 'publish' || steps.hand.outputs.to == 'keep'"

  expect(agent).toContain('\n        continue-on-error: true')
  expect(after).toMatch(/- name: Decide what the build hands on\n {8}id: hand\n {8}env:\n[^]*?\n {8}run: node factory\/factoryHandover\.ts\n/)
  expect(after).toContain(`- name: Bundle the ticket's commits\n        id: bundle\n        if: ${taken}\n`)
  expect(after).toContain(`- id: upload\n        if: ${taken}\n        uses: actions/upload-artifact@v7\n        with:\n          name: ticket\n`)
  // the tip and digests `check` and `publish` trust go out only for a build to publish
  expect(after).toContain('          if [ "$TO" != publish ]; then exit 0; fi\n          echo "tip=')
})

test('the build job still fails, as its last step, unless the build is one to publish', () => {
  const last =
    job('build')
      .trimEnd()
      .split(/\n {6}- /)
      .at(-1) ?? ''

  expect(last).toContain("if: steps.hand.outputs.to != 'publish'")
  expect(last).toContain('\n          exit 1\n')
  expect(job('check')).not.toMatch(/^ {4}if:/m)
  expect(job('publish')).not.toMatch(/^ {4}if:/m)
})

test("park says bundling or uploading failed only when one of those steps did, and names any other step's failure apart", () => {
  const reasons = job('park')
    .split('\n')
    .filter((line) => /^ {10}(if|elif) .*; then why=/.test(line))
    .map((line) => line.trim())
  const bundling = reasons.findIndex((line) => line.includes('bundling or uploading'))

  expect(reasons[bundling]).toBe(`elif [ "$BUNDLED" = failure ] || [ "$UPLOADED" = failure ]; then why="bundling or uploading the agent's commits failed"`)
  expect(reasons[bundling + 1]).toMatch(/^elif \[ "\$BUILD" != success \]; then why="a step of the build job failed after the agent finished/)
  expect(job('build')).toContain('      bundled: ${{ steps.bundle.outcome }}\n      uploaded: ${{ steps.upload.outcome }}\n')
})

test('park names the timeout of a build stopped before it recorded its result, and says where its kept commits are', () => {
  const park = job('park')

  expect(park).toContain('elif [ "$RESULT" = started ] && [ "$STOPPED" = timeout ]; then why="the agent ran past its $AGENT_MINUTES-minute timeout"')
  expect(job('build')).toContain(
    "      kept: ${{ steps.hand.outputs.to == 'keep' && steps.upload.outcome == 'success' && steps.hand.outputs.commits || '' }}\n",
  )
  expect(park).toMatch(
    /if \[ -n "\$KEPT" \]; then\n\s+kept="[^"]*\$KEPT commit\(s\)[^"]*the run's ticket artifact, as ticket\.bundle[^"]*git fetch ticket\.bundle \$BRANCH/,
  )
  expect(park).toContain('The factory parked this ticket: $why. $todo$kept$logs: $RUN_URL"')
})
