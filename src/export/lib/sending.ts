import type { FigureSet } from '../../forecast/figureSet.js'
import type { Secrets } from '../../secrets/secrets.js'
import { metricsRequest } from './otlp.js'

/**
 * Where the export's settings are kept (#633): the endpoint a team's export sends to, saved while it is on. The local
 * server build's SQLite file keeps them (storage/'s `ExportSettingsStorage`). The endpoint's key is never kept here.
 */
export interface ExportSettingsStore {
  exportEndpoint(teamId: string): string | undefined
  saveExportEndpoint(teamId: string, endpoint: string | undefined): void
}

/** What sending is opened on: the settings, the team's secrets, where its key is kept, the `fetch` it sends with, and the clock its sends are noted at. */
export interface SendingOptions {
  store: ExportSettingsStore
  secrets: Secrets
  fetch: typeof globalThis.fetch
  /** Now, which each send is noted at; the system clock unless given. */
  now?: () => Date
}

/** One send noted: the ISO instant its answer came, or it was given up, and what it said, which holds no key. */
export interface SendNoted {
  at: string
  said: string
}

/**
 * How a team's sends have gone since the app started (#634), as the Export page says it: the last the platform took,
 * and the last that failed; neither before the first send. Kept in memory, and forgotten when the export is turned off.
 */
export interface SendStatus {
  taken?: SendNoted
  failed?: SendNoted
}

/** Whether a team's export is on, and the endpoint it sends to while it is. */
export type ExportSwitch = { on: false } | { on: true; endpoint: string }

/** What came of turning the export on: on, or refused, saying why, with the endpoint as typed. */
export type TurnedOn = { kind: 'on' } | { kind: 'refused'; why: string; endpoint: string }

/** What came of turning the export off: off, or still on, the keychain having kept the key, saying why. */
export type TurnedOff = { kind: 'off' } | { kind: 'notOff'; why: string }

/** Why a send failed: the platform refused it, it couldn't be reached, or it didn't answer in time. */
export type SendFailure = 'refused' | 'unreachable' | 'noAnswer'

/**
 * What came of a test: the platform took the figures; or it failed, saying why; or nothing was sent, the export being
 * off or there being no forecast to send. What it says holds no key.
 */
export type Tested = { kind: 'taken'; said: string } | { kind: 'failed'; why: SendFailure; said: string } | { kind: 'off' } | { kind: 'nothingToSend' }

/** A team's export, as the Export page turns it on and off and tests it. */
export interface Sending {
  switchOf(teamId: string): ExportSwitch
  /** Turns it on, the key kept as the team's named secret, `exportKey`, and the endpoint in the settings; a key left blank keeps none. */
  turnOn(teamId: string, typed: { endpoint: string; key: string }): Promise<TurnedOn>
  /** Turns it off, deleting the key, then forgetting the endpoint. */
  turnOff(teamId: string): Promise<TurnedOff>
  /** Sends the figure set as it stands, where the export is on, and says whether the platform took it. */
  test(teamId: string, set: FigureSet | undefined): Promise<Tested>
  /**
   * Sends the figure set of a forecast shown (#634), where the export is on, noting how it went; nothing with it off.
   * It never rejects, so the caller can start it and not wait: a failed send is noted, not sent again, and there is no queue.
   */
  sendShown(teamId: string, set: FigureSet): Promise<void>
  /** How the team's sends have gone, the test's included. */
  statusOf(teamId: string): SendStatus
}

/** What came of a send made: taken, or failed. */
type Sent = Extract<Tested, { kind: 'taken' | 'failed' }>

/** How long a send waits for the platform's answer before giving it up. */
const WAIT_MS = 10_000

/** A team's export, its settings in `store`, its key in `secrets`, sending with `fetch`. */
export function openSending({ store, secrets, fetch, now = () => new Date() }: SendingOptions): Sending {
  const statuses = new Map<string, SendStatus>()
  // noted only while the export is on, so a send still waiting when it is turned off leaves no status behind
  const note = (teamId: string, kind: keyof SendStatus, said: string): void => {
    if (store.exportEndpoint(teamId) !== undefined) statuses.set(teamId, { ...statuses.get(teamId), [kind]: { at: now().toISOString(), said } })
  }
  const sendOn = async (teamId: string, endpoint: string, set: FigureSet): Promise<Sent> => {
    const sent = await send(fetch, endpoint, await secrets.read(teamId, 'exportKey'), set)
    note(teamId, sent.kind, sent.said)
    return sent
  }
  return {
    switchOf(teamId) {
      const endpoint = store.exportEndpoint(teamId)
      return endpoint === undefined ? { on: false } : { on: true, endpoint }
    },

    async turnOn(teamId, { endpoint, key }) {
      const typed = endpoint.trim()
      const why = refusalOf(typed)
      if (why) return { kind: 'refused', why, endpoint }
      try {
        if (key.trim() === '') await secrets.delete(teamId, 'exportKey')
        else await secrets.save(teamId, 'exportKey', key.trim())
      } catch (error) {
        // secrets/ says what failed and for which team, never the secret
        return { kind: 'refused', why: (error as Error).message, endpoint }
      }
      store.saveExportEndpoint(teamId, typed)
      return { kind: 'on' }
    },

    async turnOff(teamId) {
      try {
        await secrets.delete(teamId, 'exportKey')
      } catch (error) {
        return { kind: 'notOff', why: (error as Error).message }
      }
      store.saveExportEndpoint(teamId, undefined)
      statuses.delete(teamId)
      return { kind: 'off' }
    },

    async test(teamId, set) {
      const endpoint = store.exportEndpoint(teamId)
      if (endpoint === undefined) return { kind: 'off' }
      if (!set) return { kind: 'nothingToSend' }
      return sendOn(teamId, endpoint, set)
    },

    async sendShown(teamId, set) {
      try {
        const endpoint = store.exportEndpoint(teamId)
        if (endpoint !== undefined) await sendOn(teamId, endpoint, set)
      } catch (error) {
        // secrets/ says what failed and for which team, never the secret; `send` itself never throws
        note(teamId, 'failed', (error as Error).message)
      }
    },

    statusOf: (teamId) => ({ ...statuses.get(teamId) }),
  }
}

/** Why an endpoint is refused: not an http or https address, or one carrying a user or password; none for one taken. */
function refusalOf(endpoint: string): string | undefined {
  const url = URL.canParse(endpoint) ? new URL(endpoint) : undefined
  if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:'))
    return 'The endpoint must be an http or https address, such as https://otlp.example.com/otlp.'
  if (url.username || url.password) return 'Put the key in the key field, not in the address: the address is kept in the export’s settings.'
  return undefined
}

/** The figure set posted to the endpoint's `/v1/metrics`, the key the Authorization header's value, waiting `WAIT_MS` for the answer. */
async function send(fetch: typeof globalThis.fetch, endpoint: string, key: string | undefined, set: FigureSet): Promise<Sent> {
  const url = new URL(endpoint)
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/v1/metrics`
  const { host } = url
  const { body, figures } = metricsRequest(set)
  const giveUp = new AbortController()
  const timer = setTimeout(() => giveUp.abort(), WAIT_MS)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(key !== undefined && { Authorization: key }) },
      body,
      // a redirect is answered, not followed, so the key goes to the endpoint typed and no other
      redirect: 'manual',
      signal: giveUp.signal,
    })
    if (!response.ok) {
      const check = response.status === 401 || response.status === 403 ? ' Check the key.' : ''
      return { kind: 'failed', why: 'refused', said: `${host} refused the figures: it answered HTTP ${response.status}.${check}` }
    }
    const rejected = rejectedOf(await response.text())
    if (rejected > 0) return { kind: 'failed', why: 'refused', said: `${host} refused ${rejected} of the ${figures} figures.` }
    return { kind: 'taken', said: `${host} took the ${figures} figures.` }
  } catch {
    // the fetch's own error is dropped: nothing here can tell whether it quotes what was sent
    if (giveUp.signal.aborted) return { kind: 'failed', why: 'noAnswer', said: `${host} didn’t answer within ${WAIT_MS / 1000} seconds.` }
    return { kind: 'failed', why: 'unreachable', said: `Couldn’t reach ${host}. Check the address, and that this computer is online.` }
  } finally {
    clearTimeout(timer)
  }
}

/** How many data points an OTLP answer says it rejected (its `partialSuccess`), which a send counts only above 0; none for an answer that isn't JSON. */
function rejectedOf(answer: string): number {
  try {
    return Number(JSON.parse(answer)?.partialSuccess?.rejectedDataPoints ?? 0)
  } catch {
    return 0
  }
}
