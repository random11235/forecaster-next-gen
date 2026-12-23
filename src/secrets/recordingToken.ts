import type { Keychain } from './keychain.js'

export type { Keychain }

// The recording token (spec #489, ADR 0014): one per developer, per team, kept in the OS keychain under a service of
// its own, apart from the connection's tokens, keyed by team. The app saves it and the recording hook reads it, both
// through recording/. This file loads no keychain itself: its caller hands it one, the OS keychain's addon as the app
// or the hook loads it, or a fake in tests, so the hook's bundle holds none of `@napi-rs/keyring`'s loader.

/** The keychain service recording tokens are kept under; each team's is the item whose account is the team's ID. */
export const RECORDING_TOKEN_SERVICE = 'forecaster-recording-token'

/** How long a read or a delete may take: a keychain that asks to be unlocked, or for permission, answers no sooner, so one that would prompt fails. */
export const READ_LIMIT_MS = 1000

/** A recording token, with, for Jira, the email of the account it is sent with. */
export interface RecordingToken {
  token: string
  email?: string
}

/** A team's recording token, read: the token; none saved; or why the keychain couldn't give it. */
export type RecordingTokenRead = { status: 'read'; token: RecordingToken } | { status: 'none' } | { status: 'failed'; why: string }

/** Recording tokens in a keychain. */
export interface RecordingTokens {
  /**
   * Saves the team's recording token over the one it has, taking as long as the keychain does, as it may ask to be
   * unlocked. Fails where a delete of the team's old one may still finish, which would take this one. Throws an error
   * naming the team, never the keychain's own, which might quote the token.
   */
  save(teamId: string, token: RecordingToken): Promise<void>
  /** Reads the team's recording token, failing where the keychain refuses, or takes over `READ_LIMIT_MS`, as one asking to be unlocked does. */
  read(teamId: string): Promise<RecordingTokenRead>
  /**
   * Deletes the team's recording token, if it has one, failing where the keychain refuses, or takes over `READ_LIMIT_MS`.
   * Throws an error naming the team, never the keychain's own.
   */
  delete(teamId: string): Promise<void>
}

/** The item's version of what it holds, which this reader knows and writes. */
const ITEM_VERSION = 1

export function openRecordingTokens(keychain: Keychain, options: { service?: string; limitMs?: number } = {}): RecordingTokens {
  const { service = RECORDING_TOKEN_SERVICE, limitMs = READ_LIMIT_MS } = options
  /** Each team's delete the keychain hasn't answered: one already started can't be stopped, so it may still finish, late. */
  const deleting = new Map<string, Promise<boolean>>()
  const startDelete = (teamId: string, signal: AbortSignal): Promise<boolean> => {
    const started = keychain(service, teamId).deletePassword(signal)
    deleting.set(teamId, started)
    const answered = () => deleting.delete(teamId)
    started.then(answered, answered)
    return started
  }
  return {
    async save(teamId, { token, email }) {
      const old = deleting.get(teamId)
      // whether the old delete took its item or failed, once answered it can't take the one saved now
      if (old && (await within(limitMs, () => old.catch(() => false))) === 'late') {
        throw new Error(
          `This computer's keychain is still deleting the old recording token for team "${teamId}", so the new one wasn't saved. Check that the keychain is unlocked, then try again.`,
        )
      }
      try {
        await keychain(service, teamId).setPassword(JSON.stringify({ version: ITEM_VERSION, token, ...(email !== undefined && { email }) }))
      } catch {
        throw new Error(
          `This computer's keychain couldn't save the recording token for team "${teamId}". Check that the keychain is unlocked and that Forecaster is allowed to use it.`,
        )
      }
    },
    async read(teamId) {
      try {
        const read = await within(limitMs, (signal) => keychain(service, teamId).getPassword(signal))
        if (read === 'late')
          return { status: 'failed', why: `The keychain didn’t answer within ${limitMs / 1000} s. It may be waiting for you to unlock it or give permission.` }
        if (read.answer === null) return { status: 'none' }
        const token = tokenOf(read.answer)
        if (token === 'newer') return { status: 'failed', why: 'A newer version of Forecaster saved the token. Update Forecaster.' }
        return token
          ? { status: 'read', token }
          : { status: 'failed', why: 'What’s saved in the keychain isn’t a recording token this version of Forecaster can read. Save the token again.' }
      } catch (error) {
        // a read that failed gave no token, so the keychain's answer can't quote one: it is kept, for the page to say
        return { status: 'failed', why: answerOf(error) }
      }
    },
    async delete(teamId) {
      const done = await within(limitMs, (signal) => deleting.get(teamId) ?? startDelete(teamId, signal)).catch(() => 'refused' as const)
      if (done === 'late' || done === 'refused') {
        throw new Error(
          `The OS keychain couldn't delete the recording token for team "${teamId}". Check the keychain is unlocked and the Forecaster may use it.`,
        )
      }
    },
  }
}

/** What `ask` answers within `limitMs`; else late, its signal aborted then. */
async function within<T>(limitMs: number, ask: (signal: AbortSignal) => Promise<T>): Promise<{ answer: T } | 'late'> {
  const stop = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'late'>((resolve) => {
    timer = setTimeout(() => {
      resolve('late')
      stop.abort()
    }, limitMs)
  })
  try {
    return await Promise.race([ask(stop.signal).then((answer) => ({ answer })), late])
  } finally {
    clearTimeout(timer)
  }
}

/** The token an item holds, read strictly; newer, where a newer version saved it; none for anything else, never quoting it. */
function tokenOf(text: string): RecordingToken | 'newer' | undefined {
  let fields: unknown
  try {
    fields = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof fields !== 'object' || fields === null) return undefined
  const { version, token, email, ...rest } = fields as Record<string, unknown>
  if (typeof version === 'number' && Number.isSafeInteger(version) && version > ITEM_VERSION) return 'newer'
  if (version !== ITEM_VERSION || typeof token !== 'string' || token === '' || Object.keys(rest).length > 0) return undefined
  if (email !== undefined && typeof email !== 'string') return undefined
  return { token, ...(email !== undefined && { email }) }
}

/** What the keychain answered, on one line, kept to 200 characters: a longer one ends after a whole word, with an ellipsis. */
function answerOf(error: unknown): string {
  const said = (error instanceof Error ? error.message : String(error)).replace(/\s+/g, ' ').trim()
  return said === ''
    ? 'The keychain refused and gave no reason. If it’s locked, unlock it.'
    : said.length <= 200
      ? said
      : `${said.slice(0, 199).replace(/\s+\S*$/, '')}…`
}
