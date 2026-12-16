import { describe, expect, test } from 'vitest'
import { byRole, text } from './dom.js'
import { webPages, type WebPage } from './webPage.js'
import { SETUP_STEP_PATHS } from '../../src/app/setupSection.js'

// The web build's page served by the Worker with its backend (#543): it asks the backend whether the EM is signed in
// with GitHub, and the Inputs screen offers Sign in with GitHub, or Sign out. Signing in and out are the backend's
// (Seam E, test/backend/); the page leaves their requests to the browser.

const pages = webPages()

const setupBox = (page: WebPage): string => text(page.find('#setup-summary', page.window.HTMLElement))

/** Clicks `element`, or submits its form, as the browser would; whether the page left it to the browser. */
const leftToBrowser = (page: WebPage, event: 'click' | 'submit', element: ReturnType<typeof byRole>): boolean =>
  element.dispatchEvent(
    event === 'click'
      ? new page.window.MouseEvent('click', { bubbles: true, cancelable: true })
      : new page.window.SubmitEvent('submit', { bubbles: true, cancelable: true }),
  )

describe('served with the backend', () => {
  test('signed out, the Inputs screen offers Sign in with GitHub, which the browser follows to the backend', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: false } })

    const signIn = byRole(page.window.document, 'link', { name: 'Sign in with GitHub' })
    expect(signIn.getAttribute('href')).toBe('/api/auth/start')
    expect(leftToBrowser(page, 'click', signIn)).toBe(true)
    expect(page.askedBackend).toEqual(['GET /api/auth/session'])
  })

  test('signed in, as after GitHub’s redirect back and a reload, it says so and offers Sign out, which the browser posts to the backend', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true } })

    expect(setupBox(page)).toContain('Signed in with GitHub.')
    const signOut = byRole(page.window.document, 'button', { name: 'Sign out' })
    const form = signOut.closest('form')
    expect(form?.getAttribute('action')).toBe('/api/auth/signout')
    expect(form?.getAttribute('method')).toBe('post')
    expect(form && leftToBrowser(page, 'submit', form)).toBe(true)
  })
})

test('with no backend to ask, as a shared file, the Connect step links to the hosted page and offers no sign-in (#544)', async () => {
  const page = await pages.open({ hash: '#/inputs' })

  expect(setupBox(page)).toBe(
    'Connecting to GitHub works on the Forecaster’s hosted page: forecaster.ralph-hockley.workers.dev. This file carries no sign-in and none of your data. Jira needs the Forecaster run on your own machine.',
  )
  const hosted = byRole(page.window.document, 'link', { name: 'forecaster.ralph-hockley.workers.dev' })
  expect(hosted.getAttribute('href')).toBe('https://forecaster.ralph-hockley.workers.dev/')
  expect(text(page.window.document)).not.toContain('Sign in with GitHub')
})

describe('the Connect step, before signing in (#544)', () => {
  test('says what signing in lets the Forecaster do, on which repos, what is kept where, and how to undo it', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: false } })

    expect(setupBox(page)).toContain(
      [
        'The Forecaster can read issues, milestones and labels, and nothing else: it can’t write, comment, close or change anything.',
        'It reads only the repos the Forecaster app is installed on that you can see yourself. In an organisation, an admin approves the install.',
        'Your sign-in token is kept encrypted on the Forecaster’s server. Your forecast and setup stay in this browser only.',
        'To undo it: Disconnect, which deletes your sign-in from the Forecaster’s server and takes back its access to GitHub; revoke the Forecaster in GitHub’s settings; or uninstall the app from your repos.',
      ].join(' '),
    )
    expect(byRole(page.window.document, 'link', { name: 'GitHub’s settings' }).getAttribute('href')).toBe('https://github.com/settings/apps/authorizations')
    expect(byRole(page.window.document, 'link', { name: 'uninstall the app' }).getAttribute('href')).toBe('https://github.com/settings/installations')
  })
})

describe('the Connect step’s states (#544)', () => {
  test('links the Forecaster app to its page on GitHub, to install it from, before signing in and after', async () => {
    const app = 'https://github.com/apps/forecaster-app'
    const before = await pages.open({ hash: '#/inputs', backend: { signedIn: false, app } })
    expect(byRole(before.window.document, 'link', { name: 'the Forecaster app' }).getAttribute('href')).toBe(app)

    const after = await pages.open({ hash: '#/inputs', backend: { signedIn: true, app } })
    expect(setupBox(after)).toContain('Install the Forecaster app on your team’s repo, if it isn’t yet.')
    expect(byRole(after.window.document, 'link', { name: 'the Forecaster app' }).getAttribute('href')).toBe(app)
  })

  test('back from GitHub with an install an admin must approve, opens the Connect step saying it waits for them, the URL left clean', async () => {
    const page = await pages.open({ search: '?installation_id=&setup_action=request', backend: { signedIn: true } })

    expect(page.window.document.title).toBe('Inputs · Forecaster')
    expect(setupBox(page)).toContain(
      'Your install of the Forecaster app is waiting for an admin of your organisation to approve it. GitHub has sent them your request; until they approve it, the Forecaster can’t read the repo.',
    )
    expect(page.window.location.search).toBe('')
  })

  test('where the browser blocks cookies, says signing in needs them', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: false }, cookiesBlocked: true })

    expect(setupBox(page)).toContain('Your browser is blocking cookies for this page. Signing in needs them: allow cookies for this site, then sign in.')
  })

  test('says Jira needs the Forecaster on the EM’s own machine, and says neither warning when there’s none', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: false } })

    expect(setupBox(page)).toContain('Jira needs the Forecaster run on your own machine.')
    expect(setupBox(page)).not.toMatch(/waiting for an admin|blocking cookies/)
  })
})

describe('the privacy page (#544)', () => {
  test('opens from the Connect step, saying what’s stored, where, for how long, what never is, who runs it and how to reach them', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: false } })

    const privacy = byRole(page.window.document, 'link', { name: 'What signing in keeps, where, and for how long' })
    privacy.dispatchEvent(new page.window.MouseEvent('click', { bubbles: true, cancelable: true }))
    await page.until('the privacy page', () => page.window.document.title === 'Privacy · Forecaster')

    const said = text(page.window.document)
    for (const part of ['What’s stored', 'Where', 'For how long', 'What’s never stored', 'Who runs it', 'How to reach them']) {
      expect(said).toContain(part)
    }
    expect(said).toContain('Your GitHub user ID, and your GitHub sign-in tokens, encrypted')
    expect(said).toContain('Cloudflare')
    expect(said).toContain('Until you Disconnect, or until it goes 90 days unused')
    expect(said).toContain('Your issues, repos, queries, reads and forecasts, or anyone else’s data')
    expect(page.window.location.hash).toBe('#/privacy')
  })
})

describe('the setup steps, read through the backend’s proxy (#545)', () => {
  const REPO = '/repos/shop-team/shop'
  /** GitHub behind the proxy: the repo with one milestone and no labels, or a sign-in refused. */
  const github =
    (refused = false) =>
    (path: string) => {
      if (refused) return { status: 401, body: { error: 'Sign in to GitHub again.' } }
      if (path.startsWith(`${REPO}/milestones`)) return { status: 200, body: [{ number: 1, title: 'Checkout v2', open_issues: 3 }] }
      if (path.startsWith(`${REPO}/labels`)) return { status: 200, body: [] }
      if (path.startsWith('/search/issues')) return { status: 200, body: { total_count: 0, incomplete_results: false, items: [] } }
      return { status: 404, body: { message: 'Not Found' } }
    }

  /** Submits `repo` from the Connect step's form, as the EM types it and presses Connect. */
  function connect(page: WebPage, repo: string): void {
    page.find('input[name="repo"]', page.window.HTMLInputElement).value = repo
    page.find('form.connect button.primary', page.window.HTMLButtonElement).click()
  }

  test('Connect asks GitHub through the proxy on the page’s own origin, its cookie sent and no token, and shows the repo’s milestones', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, github: github() } })

    connect(page, 'shop-team/shop')
    await page.until('the Milestone step', () => text(page.window.document).includes('Checkout v2'))

    const proxied = page.askedBackend.flatMap((asked, at) => (asked.includes('/api/github/') ? [{ asked, sent: page.sentBackend[at] }] : []))
    expect(proxied.map(({ asked }) => asked)).toContain('GET /api/github/repos/shop-team/shop/milestones?state=open&per_page=100')
    for (const { sent } of proxied) {
      expect(sent?.credentials).toBe('same-origin')
      expect(sent?.headers.map(([name]) => name)).not.toContain('authorization')
    }
    expect(page.fetchedElsewhere).toEqual([])
  })

  test('the backend answering 401 says to sign in again, nothing saved', async () => {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, github: github(true) } })

    connect(page, 'shop-team/shop')
    await page.until('the refusal', () => text(page.window.document).includes('Sign in with GitHub again'))

    expect(text(page.find('form.connect', page.window.HTMLFormElement))).toContain(
      'GitHub refused the Forecaster’s sign-in: it has ended, or its access was taken back. Sign in with GitHub again; your setup and reads are kept.',
    )
  })

  test('GitHub answering 403, its organisation’s SSO or the app not on the repo, says what to check, not to sign in again', async () => {
    const forbidden = () => ({ status: 403, body: { message: 'Resource protected by organization SAML enforcement.' } })
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, github: forbidden } })

    connect(page, 'shop-team/shop')
    await page.until('the refusal', () => page.window.document.querySelector('form.connect [role="alert"], form.connect .error') !== null)

    const said = text(page.find('form.connect', page.window.HTMLFormElement))
    expect(said).toContain(
      'GitHub won’t let the Forecaster read shop-team/shop for you. Check the repo’s name, that the Forecaster app is installed on it, and, if its organisation uses single sign-on, that your GitHub session there is active.',
    )
    expect(said).not.toContain('Sign in with GitHub again')
  })
})

describe('Disconnect, served with the backend (#547)', () => {
  const github = (path: string) => {
    if (path.startsWith('/repos/shop-team/shop/milestones')) return { status: 200, body: [{ number: 1, title: 'Checkout v2', open_issues: 3 }] }
    if (path.startsWith('/search/issues')) return { status: 200, body: { total_count: 0, incomplete_results: false, items: [] } }
    return { status: 200, body: [] }
  }

  /** What the browser's storage holds once the EM has connected the team to `shop-team/shop`. */
  async function connectedStorage(): Promise<ReadonlyMap<string, string>> {
    const page = await pages.open({ hash: '#/inputs', backend: { signedIn: true, github } })
    page.find('input[name="repo"]', page.window.HTMLInputElement).value = 'shop-team/shop'
    page.find('form.connect button.primary', page.window.HTMLButtonElement).click()
    await page.until('the Milestone step', () => text(page.window.document).includes('Checkout v2'))
    return page.stored()
  }

  const connected = (page: WebPage): boolean => [...page.stored().values()].some((value) => value.includes('shop-team/shop'))

  test('signed in, posts to the backend, left to the browser, saying beside it that it takes back GitHub access too', async () => {
    const page = await pages.open({ hash: `#${SETUP_STEP_PATHS.connect}`, stored: await connectedStorage(), backend: { signedIn: true, github } })

    const disconnect = byRole(page.window.document, 'button', { name: 'Disconnect' })
    const form = disconnect.closest('form')
    expect(form?.getAttribute('action')).toBe('/api/auth/disconnect')
    expect(form?.getAttribute('method')).toBe('post')
    expect(form && leftToBrowser(page, 'submit', form)).toBe(true)
    expect(text(page.find('.connection', page.window.HTMLElement))).toContain(
      'Disconnect also takes back the Forecaster’s access to GitHub, and signs you out on every browser.',
    )
  })

  test('back from the backend with the grant revoked, removes the connection from this browser and says how to uninstall the app', async () => {
    const page = await pages.open({ search: '?disconnected=revoked', stored: await connectedStorage(), backend: { signedIn: false, github } })
    await page.until('the connection removed', () => !connected(page))

    expect(page.window.document.title).toBe('Inputs · Forecaster')
    expect(page.window.location.search).toBe('')
    expect(setupBox(page)).toContain(
      'Disconnected: your sign-in is deleted from the Forecaster’s server, and GitHub has taken back its access. The Forecaster app is still installed on your repos: uninstall the app there if you’re done with it.',
    )
    const links = page.window.document.querySelectorAll('.setup-summary > .note a[href="https://github.com/settings/installations"]')
    expect([...links].map((link) => link.textContent)).toEqual(['uninstall the app'])
  })

  test('back from Disconnect, the back button then shows the screen before, the Connect step not shown again', async () => {
    const page = await pages.open({ search: '?disconnected=revoked', stored: await connectedStorage(), backend: { signedIn: false, github } })
    await page.until('the connection removed', () => !connected(page))
    for (const [href, title] of [
      ['/how-it-works', 'How it works · Forecaster'],
      ['/', 'Milestone forecast · Forecaster'],
    ] as const) {
      page.find(`a[href="${href}"]`, page.window.HTMLAnchorElement).click()
      await page.until(title, () => page.window.document.title === title)
    }

    page.window.history.back()
    await page.until('How it works again', () => page.window.document.title === 'How it works · Forecaster')
  })

  test('back from the backend with the revoke failed, says to revoke the Forecaster in GitHub’s settings', async () => {
    const page = await pages.open({ search: '?disconnected=unrevoked', stored: await connectedStorage(), backend: { signedIn: false, github } })
    await page.until('the connection removed', () => !connected(page))

    expect(setupBox(page)).toContain(
      'Disconnected, but GitHub didn’t take back the Forecaster’s access: revoke the Forecaster in GitHub’s settings. The Forecaster app is still installed on your repos: uninstall the app there if you’re done with it.',
    )
    const links = page.window.document.querySelectorAll('.setup-summary > .note a[href="https://github.com/settings/apps/authorizations"]')
    expect([...links].map((link) => link.textContent)).toContain('revoke the Forecaster in GitHub’s settings')
  })
})
