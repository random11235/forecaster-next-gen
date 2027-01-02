// What the app's recording tests launch it as, and which of them this computer can run (#624).

/** Whether the tests run on Windows, whose file system keeps no modes: `chmod` takes no permission away there, and every file reads as writable by all. */
export const ON_WINDOWS = process.platform === 'win32'

/**
 * The platform a test launches recording as: Linux, whose modes macOS keeps too, so the app sets and reads them; on
 * Windows, Windows, as launched as Linux there the app would find every hook file writable by other users.
 */
export const PLATFORM: NodeJS.Platform = ON_WINDOWS ? 'win32' : 'linux'
