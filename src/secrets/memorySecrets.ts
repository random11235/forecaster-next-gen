import type { Keychain } from './keychain.js'
import type { Secrets } from './secrets.js'

/** Tracker tokens held in memory, forgotten when the process ends: the fake Seam B tests use in place of the keychain. */
export function openMemorySecrets(): Secrets {
  const tokens = new Map<string, string>()
  return {
    saveToken: async (teamId, token) => void tokens.set(teamId, token),
    token: async (teamId) => tokens.get(teamId),
    deleteToken: async (teamId) => void tokens.delete(teamId),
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
