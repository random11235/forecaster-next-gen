/**
 * The move from the Pages site (#542, spec #399's "Moving from the Pages site"). The web build moved from GitHub Pages,
 * at `https://random11235.github.io/forecaster-next-gen/`, to the Worker, and the EM's data sits in the browser's
 * storage for the old origin, which the new one can't read. The page left at the old address (`scripts/buildPagesMove.ts`,
 * its script `offerMove`) sends an EM with no data straight on; with data, it asks them to press "Move my data" (a browser
 * blocks a window opened without a press), opens the new address, and hands the data across with `postMessage`,
 * targeted at the new origin. The web build at the new address (`receiveMove`) takes it only from the old origin, from
 * the window that opened it, only once and only into storage that was empty as it opened, checked as its own
 * stored data is (`takerOfMovedData`). The old page forgets its copy only once the new one says it has it, then sends the EM there too.
 * Each page's `postMessage` targets the other's origin alone, so no other site's window hears the data.
 */
import { dataToMove, forgetMovedData, takerOfMovedData, type ForgettingStore } from '../storage/webStorage.js'

/** The old address's origin, shared by every Pages site of its owner. */
export const OLD_ORIGIN = 'https://random11235.github.io'

/** What the two pages send each other, each marked as the move's. */
type MoveMessage =
  | { forecasterMove: 'ready' }
  | { forecasterMove: 'data'; data: Record<string, string> }
  | { forecasterMove: 'moved' }
  | { forecasterMove: 'refused'; reason: string }

/** The message `event` carries, if it is the move's and comes from `origin` and the window `source`. */
function moveMessage(event: MessageEvent, origin: string, source: unknown): Partial<MoveMessage> | undefined {
  if (event.origin !== origin || event.source !== source) return undefined
  const data: unknown = event.data
  return typeof data === 'object' && data !== null && 'forecasterMove' in data ? (data as Partial<MoveMessage>) : undefined
}

/** A window the move can post to: the one the old page opened, or the new page's opener. */
interface Poster {
  postMessage(message: MoveMessage, targetOrigin: string): void
}

/** The browser's storage in `win`, if it gives any: reading `localStorage` throws where site data is blocked. */
function storageOf(win: Window): ForgettingStore | undefined {
  try {
    return win.localStorage
  } catch {
    return undefined
  }
}

/**
 * The new address's side: when this page was opened by another window, tells it, at the old origin alone, that it is
 * ready, and takes the first move it hands over into `store`, answering whether it took it. Once taken, the page
 * reloads, to show the EM's data. Called as the page opens, before its first screen saves anything: whether `store`
 * was empty is read then.
 */
export function receiveMove(win: Window, store: ForgettingStore | undefined): void {
  const opener = win.opener as Poster | null
  if (!opener || !store) return
  const takeMovedData = takerOfMovedData(store)
  const take = (event: MessageEvent): void => {
    const message = moveMessage(event, OLD_ORIGIN, opener)
    if (message?.forecasterMove !== 'data') return
    win.removeEventListener('message', take)
    const taken = takeMovedData(message.data)
    opener.postMessage('moved' in taken ? { forecasterMove: 'moved' } : { forecasterMove: 'refused', reason: taken.refused }, OLD_ORIGIN)
    if ('moved' in taken) win.location.reload()
  }
  win.addEventListener('message', take)
  opener.postMessage({ forecasterMove: 'ready' }, OLD_ORIGIN)
}

/**
 * The old address's side, run by the page `scripts/buildPagesMove.ts` builds: sends the EM to `newUrl`, at the screen the old
 * address's fragment names, when this browser holds none of their data here; otherwise shows the move, and moves
 * it at the press of its button.
 */
export function offerMove(win: Window, newUrl: string): void {
  const destination = `${newUrl}${win.location.hash}`
  const store = storageOf(win)
  const data = dataToMove(store)
  if (!store || !data) {
    win.location.replace(destination)
    return
  }
  const newOrigin = new URL(newUrl).origin
  const section = win.document.getElementById('move')
  const status = section?.querySelector('[role="status"]')
  const button = section?.querySelector('button')
  if (!section || !status || !button) throw new Error('The page has no move to offer.')
  section.hidden = false
  let opened: Poster | null = null
  win.addEventListener('message', (event) => {
    const message = moveMessage(event, newOrigin, opened)
    if (message?.forecasterMove === 'ready') opened?.postMessage({ forecasterMove: 'data', data }, newOrigin)
    if (message?.forecasterMove === 'moved') {
      forgetMovedData(store)
      win.location.replace(destination)
    }
    if (message?.forecasterMove === 'refused') {
      status.textContent = `The new address didn’t take your data: ${String(message.reason)} It is still kept here, at the old address.`
    }
  })
  button.addEventListener('click', () => {
    opened = win.open(destination, '_blank') as Poster | null
    status.textContent = opened
      ? 'Moving your data to the new address…'
      : 'Your browser blocked the new address from opening. Allow pop-ups for this page, then press Move my data again.'
  })
}
