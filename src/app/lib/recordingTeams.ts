import type { Recording, RecordingTeam } from '../../recording/recording.js'

// The teams recording knows, kept to the app's connections (spec #489, ADR 0014), and their recording tokens: one no
// longer connected, or connected to another repo since, has its token deleted, or tried again at each call and each
// launch until the keychain deletes it.

/** Keeps recording's teams and tokens, each call run after the one before, so no deletion takes a token saved since. */
export interface TeamsKept {
  /**
   * Writes the teams connected now where they changed, then deletes the tokens of repos no longer connected. Fails only
   * where the teams can't be written: a token that wasn't deleted is said in the app's log, and by the page.
   */
  update(): Promise<void>
  saveToken: Recording['saveToken']
}

export function keepTeams(recording: Recording, teams: () => RecordingTeam[]): TeamsKept {
  /** The teams last written. */
  let written: string | undefined
  let last: Promise<unknown> = Promise.resolve()
  const inOrder = <T>(work: () => Promise<T>): Promise<T> => {
    const done = last.then(work)
    last = done.catch(() => undefined)
    return done
  }
  return {
    update: () =>
      inOrder(async () => {
        const now = teams()
        if (JSON.stringify(now) !== written) {
          await recording.setTeams(now)
          written = JSON.stringify(now)
        }
        const failed = await recording.deleteRemovedTokens().catch((error: Error) => [error.message])
        for (const why of failed) console.error(`Forecaster couldn’t finish deleting the recording token of a repo that’s no longer connected: ${why}`)
      }),
    saveToken: (given) => inOrder(() => recording.saveToken(given)),
  }
}
