import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { ConnectionStorage, Storage } from '../../storage/storage.js'
import type { RecordingTeam } from '../../recording/recording.js'

// What main.ts readies recording with, read from this machine and the app's storage: the keychain's native addon the
// hook's script needs beside it, the teams whose GitHub repos a session's branch can name, and
// whether any is connected to Jira, whose tickets one can't.

/**
 * The keychain's native addon for `platform` and `arch`, which `@napi-rs/keyring` loads from the one of its optional
 * packages installed here: the hook can't bundle it, so the app copies it beside the hook's script.
 */
export function keyringAddon(platform: string = process.platform, arch: string = process.arch): string {
  const keyring = createRequire(import.meta.url).resolve('@napi-rs/keyring/package.json')
  const { optionalDependencies = {} } = JSON.parse(readFileSync(keyring, 'utf8')) as { optionalDependencies?: Record<string, string> }
  const fromKeyring = createRequire(keyring)
  const ours = Object.keys(optionalDependencies).filter((name) => name.includes(`-${platform}-${arch}`))
  for (const name of ours) {
    try {
      const manifest = fromKeyring.resolve(`${name}/package.json`)
      const { main } = JSON.parse(readFileSync(manifest, 'utf8')) as { main?: string }
      if (main) return join(dirname(manifest), main)
    } catch {
      // not installed here: another libc's, or another platform's
    }
  }
  throw new Error(`no keychain addon is installed for ${platform}-${arch}`)
}

/** The teams connected to a GitHub repo, each with its `owner/repo`: those whose tickets a session's branch can name. */
export function githubTeams(storage: Pick<Storage, 'teams'> & Pick<ConnectionStorage, 'connection'>): RecordingTeam[] {
  return storage.teams().flatMap(({ id }) => {
    const connection = storage.connection(id)
    return connection?.tracker === 'github' ? [{ id, tracker: 'github' as const, repo: `${connection.owner}/${connection.repo}` }] : []
  })
}

/** Whether a team is connected to Jira, whose tickets a session's branch can't name yet. */
export function jiraConnected(storage: Pick<Storage, 'teams'> & Pick<ConnectionStorage, 'connection'>): boolean {
  return storage.teams().some(({ id }) => storage.connection(id)?.tracker === 'jira')
}
