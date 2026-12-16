import { afterEach, describe, expect, test, vi } from 'vitest'
import { HTMLElement, Window } from 'happy-dom'
import { OLD_ORIGIN, offerMove, receiveMove } from '../../src/app/pagesMove.js'
import { newAddress, pagesMovePage, pagesMoveSite } from '../../scripts/buildPagesMove.ts'
import { openWebStorage } from '../../src/storage/webStorage.js'
import { byRole, text } from './dom.js'

// The move from the Pages site (#542): the page left at the old address, which hands the EM's data to the web build
// at the new one, and the web build's side of it. Each runs in a happy-dom window of its own. happy-dom's
// `postMessage` gives neither the sender's origin nor its window, so each window's handle on the other here delivers
// as a browser does: only to the origin it targets, from the sender's origin, with the sender's handle as its source.

const NEW_URL = 'https://forecaster.ralph-hockley.workers.dev/'
const NEW_ORIGIN = 'https://forecaster.ralph-hockley.workers.dev'

/** The EM's data as the old address keeps it: a team with its milestone, and its forecast ledger. */
function oldData(): Map<string, string> {
  const items = new Map<string, string>()
  const storage = openWebStorage({ getItem: (key) => items.get(key) ?? null, setItem: (key, value) => void items.set(key, value) })
  storage.saveTeam({ id: 'team', name: 'My team', source: 'manual', sourceRef: '', installedAt: '2026-01-01T00:00:00Z' })
  storage.saveMilestoneInputs({
    teamId: 'team',
    name: 'Launch',
    startDate: '2026-11-02',
    ticketsRemaining: 30,
    ticketsSource: 'typed',
    ambiguity: 'medium',
    cadenceDays: 7,
    paceMode: 'range',
    paceRange: { low: 5, high: 10 },
    paceCounts: [],
    paceWindow: { action: undefined, skippedPeriods: [] },
    seenReads: { ticketsRemaining: undefined, pace: undefined },
  })
  return items
}

/** A window posting to `to` as `from` would: the handle `from` holds on `to`, its own handle as `to` sees it being `back()`. */
function handle(from: Window, to: Window, back: () => unknown): { postMessage(data: unknown, targetOrigin: string): void } {
  return {
    postMessage(data, targetOrigin) {
      if (targetOrigin !== to.location.origin) return
      setTimeout(() => to.dispatchEvent(new to.MessageEvent('message', { data: structuredClone(data), origin: from.location.origin, source: back() as null })))
    },
  }
}

/** happy-dom's window as the browser's, which the move's functions take: it has all of the parts they use. */
const asBrowser = (window: Window): globalThis.Window => window as unknown as globalThis.Window

const windows: Window[] = []
afterEach(async () => {
  for (const each of windows.splice(0)) await each.happyDOM.close()
})

/** A window at `url`, its storage holding `stored`, and its `location.replace` and `reload` kept rather than followed. */
function windowAt(url: string, stored: ReadonlyMap<string, string> = new Map()) {
  const window = new Window({ url })
  windows.push(window)
  for (const [key, value] of stored) window.localStorage.setItem(key, value)
  const went: string[] = []
  window.location.replace = (to: string | URL) => void went.push(String(to))
  const reload = vi.fn()
  window.location.reload = reload
  const keys = () => Array.from({ length: window.localStorage.length }, (_, at) => window.localStorage.key(at))
  return { window, went, reload, keys }
}

/**
 * The old address's page at `hash`, its storage holding `stored`, offering the move; pressing its button opens the
 * new address's page, which holds `newStored` and answers the move. `blocked` refuses the new window, as a pop-up blocker does.
 */
function oldPage({ stored = oldData(), newStored = new Map<string, string>(), hash = '', blocked = false } = {}) {
  const old = windowAt(`${OLD_ORIGIN}/forecaster-next-gen/${hash}`, stored)
  old.window.document.write(pagesMovePage(NEW_URL, ''))
  const opened: string[] = []
  let fresh: ReturnType<typeof windowAt> | undefined
  old.window.open = ((url: string) => {
    opened.push(url)
    if (blocked) return null
    const page = windowAt(url, newStored)
    fresh = page
    const toNew = handle(old.window, page.window, () => toOld)
    const toOld = handle(page.window, old.window, () => toNew)
    Object.defineProperty(page.window, 'opener', { value: toOld })
    receiveMove(asBrowser(page.window), page.window.localStorage)
    return toNew
  }) as typeof old.window.open
  offerMove(asBrowser(old.window), NEW_URL)
  const button = (): HTMLElement => byRole(old.window.document, 'button', { name: 'Move my data' }) as HTMLElement
  return { ...old, opened, button, fresh: () => fresh, status: () => text(old.window.document) }
}

/** Waits until `done()` holds, as the windows' messages pass. */
async function until(done: () => boolean): Promise<void> {
  await vi.waitFor(() => expect(done()).toBe(true))
}

describe('the old address’s page', () => {
  test('with no Forecaster data, sends the EM straight to the new address, at the screen they bookmarked', () => {
    const old = oldPage({ stored: new Map([['another-site', 'theirs']]), hash: '#/inputs' })

    expect(old.went).toEqual([`${NEW_URL}#/inputs`])
    expect(old.opened).toEqual([])
  })

  test('with Forecaster data, stays and asks the EM to press Move my data, naming the new address', () => {
    const old = oldPage()

    expect(old.went).toEqual([])
    expect(old.status()).toContain(NEW_URL)
    expect(old.button()).toBeDefined()
  })

  test('moves the data on a press: the new address takes it, the old forgets it, then sends the EM there', async () => {
    const old = oldPage({ hash: '#/inputs' })

    old.button().click()
    await until(() => old.went.length > 0)

    expect(old.opened).toEqual([`${NEW_URL}#/inputs`])
    expect(old.went).toEqual([`${NEW_URL}#/inputs`])
    expect(old.keys()).toEqual([])
    const moved = old.fresh()
    if (!moved) throw new Error('No new window opened.')
    expect(moved.reload).toHaveBeenCalledOnce()
    expect(openWebStorage(moved.window.localStorage).milestoneInputs('team')?.name).toBe('Launch')
  })

  test('keeps its data, and says why, when the new address refuses it', async () => {
    const old = oldPage({ newStored: new Map([['forecaster', '{}']]) })

    old.button().click()
    await until(() => old.status().includes('already holds'))

    expect(old.went).toEqual([])
    expect(old.keys()).toEqual(['forecaster'])
    expect(old.fresh()?.window.localStorage.getItem('forecaster')).toBe('{}')
  })

  test('says to allow the new window when the browser blocks it, and keeps its data', () => {
    const old = oldPage({ blocked: true })

    old.button().click()

    expect(old.status()).toContain('blocked')
    expect(old.went).toEqual([])
    expect(old.keys()).toEqual(['forecaster'])
  })
})

describe('the new address’s side of the move', () => {
  /** The web build's page at the new address, opened by `opener`, taking moves; and what it sent `opener`. */
  function newPage(stored = new Map<string, string>()) {
    const page = windowAt(NEW_URL, stored)
    const sent: unknown[] = []
    const opener = { postMessage: (data: unknown, origin: string) => void sent.push([data, origin]) }
    Object.defineProperty(page.window, 'opener', { value: opener })
    receiveMove(asBrowser(page.window), page.window.localStorage)
    const hand = (data: unknown, { origin = OLD_ORIGIN, source = opener as unknown } = {}) =>
      page.window.dispatchEvent(new page.window.MessageEvent('message', { data, origin, source: source as null }))
    return { ...page, sent, hand }
  }

  const DATA = { forecasterMove: 'data', data: { forecaster: '{"teams":[]}' } }

  test('tells its opener, at the old origin only, that it is ready', () => {
    expect(newPage().sent).toEqual([[{ forecasterMove: 'ready' }, OLD_ORIGIN]])
  })

  test.each([
    ['another origin', { origin: NEW_ORIGIN }],
    ['a window that didn’t open it', { source: {} }],
  ])('takes nothing handed over from %s', (_, from) => {
    const page = newPage()

    page.hand(DATA, from)

    expect(page.keys()).toEqual([])
    expect(page.sent).toHaveLength(1)
  })

  test('takes a move only once', () => {
    const page = newPage()

    page.hand({ forecasterMove: 'data', data: { forecaster: '{' } })
    page.hand(DATA)

    expect(page.keys()).toEqual([])
    expect(page.sent[1]).toEqual([{ forecasterMove: 'refused', reason: expect.stringContaining('JSON') }, OLD_ORIGIN])
    expect(page.sent).toHaveLength(2)
  })

  test('with no opener, listens for nothing', () => {
    const page = windowAt(NEW_URL)
    receiveMove(asBrowser(page.window), page.window.localStorage)

    page.window.dispatchEvent(new page.window.MessageEvent('message', { data: DATA, origin: OLD_ORIGIN }))
    expect(page.keys()).toEqual([])
  })
})

describe('the old address’s page, as built', () => {
  test('runs its script as bundled: with Forecaster data, it offers the move', async () => {
    const built = new Window({
      url: `${OLD_ORIGIN}/forecaster-next-gen/`,
      settings: { enableJavaScriptEvaluation: true, suppressInsecureJavaScriptEnvironmentWarning: true },
    })
    windows.push(built)
    built.localStorage.setItem('forecaster', '{"teams":[]}')

    built.document.write(await pagesMoveSite(NEW_URL))

    expect(built.document.getElementById('move')?.hasAttribute('hidden')).toBe(false)
    expect(text(built.document)).toContain(`Its new address is ${NEW_URL}.`)
  })

  test.each(['http://forecaster.example.workers.dev/', 'https://forecaster.example.workers.dev/app', 'https://x.dev/#/inputs', 'not a URL', undefined])(
    'refuses %s as the new address',
    (address) => {
      expect(() => newAddress(address)).toThrow('https origin')
    },
  )
})
