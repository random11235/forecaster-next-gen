// The token records' encryption (#543; spec #399's "Encryption"): AES-GCM with a 256-bit key through `crypto.subtle`,
// a fresh random 96-bit IV each write, and the user ID and key version as additional data, so a record can't be moved
// to another user or passed off as another key's.
import { fromBase64, toBase64 } from './encoding.js'

/** The configured keys, by version; new writes use the newest. A version missing from them is retired. */
export interface KeyRing {
  newest: number | undefined
  keys: ReadonlyMap<number, Promise<CryptoKey>>
}

/** The keys given, each base64 of 32 bytes by its version; one that isn't is left out. */
export function keyRing(given: Readonly<Record<number, string>>): KeyRing {
  const keys = new Map<number, Promise<CryptoKey>>()
  for (const [version, key] of Object.entries(given)) {
    const raw = fromBase64(key.trim())
    if (!/^\d+$/.test(version) || raw?.length !== 32) continue
    keys.set(Number(version), crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']))
  }
  return { newest: keys.size === 0 ? undefined : Math.max(...keys.keys()), keys }
}

/** A record's plaintext encrypted for `userId` under the newest key. */
export interface Sealed {
  tokens: string
  iv: string
  keyVersion: number
}

const additionalData = (userId: number, keyVersion: number): Uint8Array<ArrayBuffer> =>
  new TextEncoder().encode(`forecaster-token-record:${userId}:${keyVersion}`)

/** `plaintext` sealed for `userId` under the newest key, with a fresh `iv`. Throws with no key configured. */
export async function sealed(ring: KeyRing, userId: number, plaintext: string, iv: Uint8Array<ArrayBuffer>): Promise<Sealed> {
  const keyVersion = ring.newest
  const key = keyVersion === undefined ? undefined : await ring.keys.get(keyVersion)
  if (keyVersion === undefined || key === undefined) throw new Error('No encryption key is configured.')
  const data = new TextEncoder().encode(plaintext)
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: additionalData(userId, keyVersion) }, key, data)
  return { tokens: toBase64(new Uint8Array(cipher)), iv: toBase64(iv), keyVersion }
}

/** The plaintext of a record stored for `userId`; none for one under a retired key, tampered with, or moved from another user. */
export async function opened(ring: KeyRing, userId: number, record: Sealed): Promise<string | undefined> {
  const key = ring.keys.get(record.keyVersion)
  const iv = fromBase64(record.iv)
  const cipher = fromBase64(record.tokens)
  if (key === undefined || iv === undefined || cipher === undefined) return undefined
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: additionalData(userId, record.keyVersion) }, await key, cipher)
    return new TextDecoder().decode(plain)
  } catch {
    return undefined
  }
}
