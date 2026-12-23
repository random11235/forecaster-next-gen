import type { Keychain } from './keychain.js'
import type { SecretName, Secrets } from './secrets.js'

/** Secrets held in memory, forgotten when the process ends: the fake Seam B tests use in place of the keychain. */
export function openMemorySecrets(): Secrets {
  const secrets = new Map<string, string>()
  const key = (teamId: string, name: SecretName) => JSON.stringify([teamId, name])
  return {
    save: async (teamId, name, secret) => void secrets.set(key(teamId, name), secret),
    read: async (teamId, name) => secrets.get(key(teamId, name)),
    delete: async (teamId, name) => void secrets.delete(key(teamId, name)),
  }
}

/** A keychain held in memory, forgotten when the process ends: the fake that stands in for the OS keychain in demo mode and tests. */
export function memoryKeychain(): Keychain {
  const items = new Map<string, string>()
  return (service, account) => {
    const key = JSON.stringify([service, account])
    return {
      setPassword: async (password) => void items.set(key, password),
      getPassword: async () => items.get(key) ?? null,
      deletePassword: async () => items.delete(key),
    }
  }
}
