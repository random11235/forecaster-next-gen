import { afterEach, describe, expect, test, vi } from 'vitest'
import { Element, HTMLFormElement, HTMLInputElement } from 'happy-dom'
import { byRole, text } from './dom.js'
import { webPages, type GitHubProxy } from './webPage.js'
import { at, click, field } from './webPageControls.js'
import { COMPARABLE_WORK_STEP } from '../../src/app/queryStepSection.js'

// The web build's page script (`webMain.ts`) reading the tracker from a control it shows in place, run in happy-dom: the
// reading state at the step acted on (#574), and a wait the proxy's rate limit asks for (#577).

const pages = webPages()

describe('reading the tracker, from a control the page shows in place (#574)', () => {
  const REPO = '/repos/shop-team/shop'
  const TYPED = 'label:slow'
  /** GitHub behind the proxy: the repo with one milestone, its reads answered at once, but for the typed query's, which `held` answers. */
  const github = (held?: Promise<{ status: number; body: unknown }>, limitedFirst = false): GitHubProxy => {
    let slowReads = 0
    return (path) => {
      if (held && path.includes('slow')) return limitedFirst && slowReads++ === 0 ? LIMITED : held
      if (path.startsWith(`${REPO}/milestones`)) return { status: 200, body: [{ number: 1, title: 'Checkout v2', open_issues: 3 }] }
      if (path.startsWith('/search/issues')) return { status: 200, body: { total_count: 0, incomplete_results: false, items: [] } }
      return { status: 200, body: [] }
    }
  }
  const NONE = { status: 200, body: { total_count: 0, incomplete_results: false, items: [] } }
  /** The proxy's rate limit, as it answers a read past its 60 a minute. */
  const LIMITED = { status: 429, body: { error: 'Rate limited.' }, headers: { 'Retry-After': '60' } }

  /** What the browser's storage holds once the EM has connected to `shop-team/shop` and picked its milestone. */
  async function pickedMilestone(): Promise<ReadonlyMap<string, string>> {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, github: github() } })
    page.find('input[name="repo"]', HTMLInputElement).value = 'shop-team/shop'
    page.find('form.connect button.primary', page.window.HTMLButtonElement).click()
    await page.until('the Milestone step', () => text(page.window.document).includes('Checkout v2'))
    click(page, byRole(page.window.document, 'button', { name: /^Checkout v2/ }))
    await page.until('the milestone picked', () => page.window.document.querySelector('.chips') !== null)
    return page.stored()
  }

  /**
   * The Comparable work step open for editing, the typed query's read held until `answer` is called; rate-limited
   * first, where `limitedFirst`, its retry held.
   */
  async function editing(limitedFirst = false) {
    let answer: (answered: { status: number; body: unknown }) => void = () => {}
    const held = new Promise<{ status: number; body: unknown }>((resolve) => (answer = resolve))
    const hash = `#${COMPARABLE_WORK_STEP.urls.editing.split('#')[0]}`
    const page = await pages.open({ hash, stored: await pickedMilestone(), backend: { signedIn: true, github: github(held, limitedFirst) } })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const enter = (): void => {
      field(page, COMPARABLE_WORK_STEP.paths.edit, 'query').value = TYPED
      // Enter in the field submits its form, with no button
      page
        .find(`form[action^="${COMPARABLE_WORK_STEP.paths.edit}"]`, HTMLFormElement)
        .dispatchEvent(new page.window.SubmitEvent('submit', { bubbles: true, cancelable: true }))
    }
    const step = (): Element => at(page, `section#${COMPARABLE_WORK_STEP.id}`)
    // what the page's status regions say; a section's message place (#646) is one, saying nothing while empty
    const status = (): string =>
      [...page.window.document.querySelectorAll('[role="status"]')]
        .map(text)
        .filter((said) => said !== '')
        .join(' ')
    const reads = (): number => page.askedBackend.filter((asked) => asked.includes('slow')).length
    return { page, answer, enter, step, status, reads }
  }

  afterEach(() => void vi.useRealTimers())

  test('says nothing for 300 ms, marking the step busy at once, then names the query and the tracker', async () => {
    const { enter, step, status } = await editing()

    enter()
    await vi.advanceTimersByTimeAsync(299)
    expect(step().getAttribute('aria-busy')).toBe('true')
    expect(status()).toBe('')
    await vi.advanceTimersByTimeAsync(1)

    expect(status()).toBe(`Reading ${TYPED} from GitHub…`)
    const glyph = step().querySelector('[role="status"] svg')
    expect(glyph?.getAttribute('aria-hidden')).toBe('true')
    expect(glyph?.querySelector('[style], animate, animateTransform')).toBeNull()
  })

  test('the glyph moves by stylesheet keyframes on transform and opacity alone, and stands still for reduced motion', async () => {
    const page = await pages.open()
    const style = [...page.window.document.querySelectorAll('style')].map((sheet) => sheet.textContent).join('\n')

    const frames = style.match(/@keyframes reading-scan \{([^]*?)\n {4}\}/)?.[1] ?? ''
    expect(frames).not.toBe('')
    expect(new Set([...frames.matchAll(/([a-z-]+):/g)].map(([, property]) => property))).toEqual(new Set(['transform', 'opacity']))
    expect(style).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\.reading-state \.glyph \.scan \{ animation: none; \}/)
  })

  test('a second press in the busy step sends no second read', async () => {
    const { enter, reads } = await editing()

    enter()
    await vi.advanceTimersByTimeAsync(10)
    enter()
    await vi.advanceTimersByTimeAsync(500)

    expect(reads()).toBe(1)
  })

  test('once shown, stays 400 ms, then clears as the step shows the read', async () => {
    const { page, answer, enter, step, status } = await editing()
    enter()
    await vi.advanceTimersByTimeAsync(300)

    answer(NONE)
    await vi.advanceTimersByTimeAsync(399)
    expect(status()).toBe(`Reading ${TYPED} from GitHub…`)
    await vi.advanceTimersByTimeAsync(1)
    await page.until('the step shown again', () => !step().hasAttribute('aria-busy'))

    expect(step().hasAttribute('aria-busy')).toBe(false)
    expect(status()).toBe('')
  })

  test('a read that fails clears the state, the step saying why', async () => {
    const { page, answer, enter, step, status } = await editing()
    enter()
    await vi.advanceTimersByTimeAsync(300)

    answer({ status: 422, body: { message: 'Validation Failed', errors: [{ message: 'The query is not valid.' }] } })
    await vi.advanceTimersByTimeAsync(400)
    await page.until('the step shown again', () => !step().hasAttribute('aria-busy'))

    expect(text(step().querySelector('[role="alert"]') ?? step())).toContain('The query is not valid.')

    expect(step().hasAttribute('aria-busy')).toBe(false)
    expect(status()).toBe('')
  })

  test('a choice pressed names the query it picks', async () => {
    const held: GitHubProxy = (path) => (path.startsWith('/search/issues') && path.includes('milestone%3A') ? new Promise(() => {}) : github()(path))
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, github: held } })
    page.find('input[name="repo"]', HTMLInputElement).value = 'shop-team/shop'
    page.find('form.connect button.primary', page.window.HTMLButtonElement).click()
    await page.until('the Milestone step', () => text(page.window.document).includes('Checkout v2'))
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

    click(page, byRole(page.window.document, 'button', { name: /^Checkout v2/ }))
    await vi.advanceTimersByTimeAsync(300)

    expect(text(at(page, '[role="status"]'))).toBe('Reading milestone:"Checkout v2" from GitHub…')
  })

  test('a read the proxy rate-limits says so on the busy step, counting down the wait with the perforation glyph', async () => {
    const { enter, step, status, reads } = await editing(true)

    enter()
    await vi.advanceTimersByTimeAsync(299)
    expect(status()).toBe('')
    await vi.advanceTimersByTimeAsync(1)

    expect(step().getAttribute('aria-busy')).toBe('true')
    expect(status()).toBe('GitHub asked us to wait — trying again in 60 s')
    const glyph = step().querySelector('[role="status"] svg.perforation')
    expect(glyph?.getAttribute('aria-hidden')).toBe('true')
    expect(glyph?.querySelector('[style], animate, animateTransform')).toBeNull()
    const filled = (): number => step().querySelectorAll('[role="status"] .perforation .dot.filled').length
    const dots = step().querySelectorAll('[role="status"] .perforation .dot').length
    expect(dots).toBeGreaterThan(1)
    expect(filled()).toBe(0)

    await vi.advanceTimersByTimeAsync(30_000)
    expect(status()).toBe('GitHub asked us to wait — trying again in 30 s')
    // the seconds left are a region of their own, so a screen reader hears the wait said once, not each second
    expect(step().querySelector('[role="status"] [aria-live="off"]')?.textContent).toBe('30 s')
    expect(filled()).toBeGreaterThan(0)
    expect(filled()).toBeLessThan(dots)
    expect(reads()).toBe(1)
  })

  test('once the wait is out, the retry sent, the step says it is reading again, and clears as the step shows the read', async () => {
    const { page, answer, enter, step, status, reads } = await editing(true)
    enter()
    await vi.advanceTimersByTimeAsync(300)

    await vi.advanceTimersByTimeAsync(60_000)
    expect(reads()).toBe(2)
    expect(status()).toBe(`Reading ${TYPED} from GitHub…`)
    expect(step().querySelector('[role="status"] svg.perforation')).toBeNull()

    answer(NONE)
    await vi.advanceTimersByTimeAsync(400)
    await page.until('the step shown again', () => !step().hasAttribute('aria-busy'))
    expect(status()).toBe('')
  })

  test('the perforation fills by stylesheet opacity alone, and stands still for reduced motion, the text counting down', async () => {
    const page = await pages.open()
    const style = [...page.window.document.querySelectorAll('style')].map((sheet) => sheet.textContent).join('\n')

    const filling = style.match(/\.reading-state \.perforation \.dot \{([^}]*)\}/)?.[1] ?? ''
    expect(filling).toMatch(/transition: opacity /)
    expect(style).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{[^@]*\.reading-state \.perforation \.dot(, [^{]*)? \{ transition: none; opacity: [\d.]+; \}/,
    )
  })
})
