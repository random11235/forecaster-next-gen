import { chmod, copyFile, mkdir, rename } from 'node:fs/promises'
import { basename, join } from 'node:path'

// The hook's files in the app's data folder (spec #489, "The script"): its script, and beside it the keychain's native
// addon (`@napi-rs/keyring`), which the bundled script can't hold. The app rewrites both from its own copies at each
// launch, into a folder only the user can write: mode 0700 on macOS and Linux, where the files are made the user's
// alone too; on Windows, the folder is in the user's own `%LOCALAPPDATA%`, which only they can write.

/** The app's own copies of the hook's files. */
export interface HookSources {
  /** The bundled hook, `dist/sessionEndHook.js`. */
  script: string
  /** The keychain's addon for this platform, such as `keyring.linux-x64-gnu.node`. */
  addon: string
}

/** Where the hook's files were written. */
export interface HookFiles {
  script: string
  addon: string
}

/**
 * The script's name in the folder: `.mjs`, so Node runs it as the ES module it is bundled as wherever the folder is,
 * with no `package.json` beside it.
 */
const SCRIPT = 'sessionEndHook.mjs'

/** Rewrites the hook's script and addon into `folder` from `from`, making `folder` and them writable by the user alone. */
export async function writeHookFiles(from: HookSources, folder: string, platform: NodeJS.Platform = process.platform): Promise<HookFiles> {
  const posix = platform !== 'win32'
  await mkdir(folder, { recursive: true, ...(posix && { mode: 0o700 }) })
  if (posix) await chmod(folder, 0o700)
  const written = { script: join(folder, SCRIPT), addon: join(folder, basename(from.addon)) }
  await copyWhole(from.script, written.script, posix ? 0o600 : undefined)
  await copyWhole(from.addon, written.addon, posix ? 0o700 : undefined)
  return written
}

/** Copies `from` to a temporary name beside `to`, sets its mode, then renames it over `to`. */
async function copyWhole(from: string, to: string, mode: number | undefined): Promise<void> {
  const temporary = `${to}.${process.pid}.tmp`
  await copyFile(from, temporary)
  if (mode !== undefined) await chmod(temporary, mode)
  await rename(temporary, to)
}
