import { access, constants, mkdir, readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'

// The app's own recording folder: made at launch, and whether the app can still read and write it.

/** Makes `base`, the user's alone as it is made, so a fresh folder is never noted as tightened; the folder it is in is left as made, as it may be the user's home. */
export async function makeFolder(base: string, platform: NodeJS.Platform): Promise<void> {
  await mkdir(dirname(base), { recursive: true })
  await mkdir(base, { recursive: true, ...(platform !== 'win32' && { mode: 0o700 }) })
}

/** Why the app can't write `base`, the `ledger` in it, or one of the ledger's folders, by the first it can't; none where it can. */
export async function folderTrouble(base: string, ledger: string): Promise<string | undefined> {
  try {
    await writable(base)
    await writable(ledger)
    for (const entry of await readdir(ledger, { withFileTypes: true })) if (entry.isDirectory()) await writable(join(ledger, entry.name))
    return undefined
  } catch (error) {
    if (!isFileError(error)) throw error
    // a ledger not made yet is made by whoever first writes it; a turn's folder may go as it is looked at
    return error.code === 'ENOENT' ? undefined : error.message
  }
}

const writable = (folder: string) => access(folder, constants.R_OK | constants.W_OK | constants.X_OK)

/** Whether `error` is the file system's own, such as `EACCES` or `ENOSPC`. */
export const isFileError = (error: unknown): error is NodeJS.ErrnoException => error instanceof Error && 'syscall' in error && 'code' in error
