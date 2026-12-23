import { AsyncEntry } from '@napi-rs/keyring'
import type { Keychain, KeychainItem } from './keychain.js'
import type { SecretName, Secrets } from './secrets.js'

export type { Keychain, KeychainItem }

/** The OS keychain: the macOS Keychain, the Windows Credential Manager, or the Secret Service on Linux. */
export const osKeychain: Keychain = (service, account) => new AsyncEntry(service, account)

/**
 * The keychain service each secret is kept under; each team's is the item whose account is the team's ID. The tracker
 * token's is the service earlier releases kept it under, so a token they saved is still read.
 */
export const SECRET_SERVICES: Record<SecretName, string> = { trackerToken: 'forecaster-tracker-token' }

/** What a failure calls each secret. */
const SAID: Record<SecretName, string> = { trackerToken: 'tracker token' }

/**
 * Secrets in the OS keychain, keyed by team and name. `services` names the keychain service for a name (tests use
 * their own), and `keychain` stands in for the OS keychain in the tests that make it fail. A failure throws an error
 * naming what failed and for which team, without the keychain's own error, which might quote the secret.
 */
export function openKeychainSecrets(options: { services?: Partial<Record<SecretName, string>>; keychain?: Keychain } = {}): Secrets {
  const { keychain = osKeychain } = options
  const services = { ...SECRET_SERVICES, ...options.services }

  async function attempt<T>(doing: string, teamId: string, name: SecretName, action: (item: KeychainItem) => Promise<T>): Promise<T> {
    try {
      return await action(keychain(services[name], teamId))
    } catch {
      // The keychain's own error is dropped, message and all: nothing here can tell whether it quotes the secret.
      throw new Error(`The OS keychain couldn't ${doing} the ${SAID[name]} for team "${teamId}". Check the keychain is unlocked and the Forecaster may use it.`)
    }
  }

  return {
    save: (teamId, name, secret) => attempt('save', teamId, name, (item) => item.setPassword(secret)),
    read: (teamId, name) => attempt('read', teamId, name, async (item) => (await item.getPassword()) ?? undefined),
    delete: (teamId, name) => attempt('delete', teamId, name, async (item) => void (await item.deletePassword())),
  }
}
