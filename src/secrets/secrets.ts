/**
 * The names a team's secrets are kept under. Each is one secret per team: `trackerToken`, the token its tracker is
 * read with; `exportKey`, the key its export sends to the metrics endpoint with (#633). A later secret is one more
 * name, and needs no new method.
 */
export type SecretName = 'trackerToken' | 'exportKey'

/**
 * Where a team's secrets are kept, keyed by team and name: the OS keychain in the local server build
 * (`openKeychainSecrets`), in memory in tests (`openMemorySecrets`). The browser build has none. Nothing else holds
 * them: the tracker token goes from here to the connector when the connector is built, and the export key to the
 * export's sender when it sends. No error or log from here includes a secret.
 */
export interface Secrets {
  /** Saves the team's secret of that name, replacing the one it has. */
  save(teamId: string, name: SecretName, secret: string): Promise<void>
  /** The team's secret of that name, if one is saved. */
  read(teamId: string, name: SecretName): Promise<string | undefined>
  /** Forgets the team's secret of that name; nothing happens when it has none. */
  delete(teamId: string, name: SecretName): Promise<void>
}
