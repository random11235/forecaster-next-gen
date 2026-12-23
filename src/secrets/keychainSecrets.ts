import { AsyncEntry } from '@napi-rs/keyring'
import type { Keychain, KeychainItem } from './keychain.js'
import type { SecretName, Secrets } from './secrets.js'

export type { Keychain, KeychainItem }

/** The OS keychain: the macOS Keychain, the Windows Credential Manager, or the Secret Service on Linux. */
export const osKeychain: Keychain = (service, account) => new AsyncEntry(service, account)

/**
 * Each secret's keychain service, its item for a team the one whose account is the team's ID, and what a failure calls
 * it. The tracker token's service is the one earlier releases kept it under, so a token they saved is still read.
 */
const KEPT: Record<SecretName, { service: string; said: string }> = {
  trackerToken: { service: 'forecaster-tracker-token', said: 'tracker token' },
  exportKey: { service: 'forecaster-export-key', said: 'metrics endpoint’s key' },
}

/**
 * Secrets in the OS keychain, keyed by team and name. `services` names the keychain service for a name (tests use
 * their own), and `keychain` stands in for the OS keychain in the tests that make it fail. A failure throws an error
 * naming what failed and for which team, without the keychain's own error, which might quote the secret.
 */
export function openKeychainSecrets(options: { services?: Partial<Record<SecretName, string>>; keychain?: Keychain } = {}): Secrets {
  const { keychain = osKeychain, services = {} } = options

  async function attempt<T>(doing: string, teamId: string, name: SecretName, action: (item: KeychainItem) => Promise<T>): Promise<T> {
    try {
      return await action(keychain(services[name] ?? KEPT[name].service, teamId))
    } catch {
      // The keychain's own error is dropped, message and all: nothing here can tell whether it quotes the secret.
      throw new Error(
        `The OS keychain couldn't ${doing} the ${KEPT[name].said} for team "${teamId}". Check the keychain is unlocked and the Forecaster may use it.`,
      )
    }
  }

  return {
    save: (teamId, name, secret) => attempt('save', teamId, name, (item) => item.setPassword(secret)),
    read: (teamId, name) => attempt('read', teamId, name, async (item) => (await item.getPassword()) ?? undefined),
    delete: (teamId, name) => attempt('delete', teamId, name, async (item) => void (await item.deletePassword())),
  }
}
