import { describe, expect, test } from 'vitest'
import { byRole, text } from './dom.js'
import { webPages, type WebPage } from './webPage.js'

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

test('with no backend to ask, as a shared file, the Inputs screen says the Forecaster can also connect, as before', async () => {
  const page = await pages.open({ hash: '#/inputs' })

  expect(setupBox(page)).toContain('The Forecaster can also connect to GitHub and Jira.')
  expect(text(page.window.document)).not.toContain('Sign in with GitHub')
})
