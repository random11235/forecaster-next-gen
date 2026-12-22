// A keychain, as `@napi-rs/keyring` opens its items: types alone, so whatever names one (recording/'s hook bundle, the
// page's types) loads nothing. The OS keychain itself is keychainSecrets.ts's `osKeychain`.

/** One keychain item, as `@napi-rs/keyring`'s `AsyncEntry` reads and writes it. */
export interface KeychainItem {
  setPassword(password: string): Promise<void>
  /** The item's password, or null when there is no such item; given up on once `signal` aborts. */
  getPassword(signal?: AbortSignal): Promise<string | null>
  /** True when an item was deleted, false when there was none. `signal` stops a delete not yet started: one under way still finishes. */
  deletePassword(signal?: AbortSignal): Promise<boolean>
}

/** Opens the keychain item for a service and account. */
export type Keychain = (service: string, account: string) => KeychainItem
