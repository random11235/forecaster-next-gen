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
  const check = job('check')

  expect(check).toContain("{ $CHECK_COMMAND; } || { echo '::warning::")
  expect(check.match(/\$CHECK_COMMAND; \}/g)).toHaveLength(2)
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
