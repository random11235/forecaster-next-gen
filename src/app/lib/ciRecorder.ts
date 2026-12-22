import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

// The CI recorder this copy of the app ships (#609), for the Recording usage page's CI step: its release, version and
// sha256, hashed from the built file the release uploads, so the step checks the recorder it downloads against it.

/** Where this copy of the app's CI recorder is, and the release it ships in: its repo, none where the build names none, and its version. */
export interface CiRecorderSource {
  /** The built recorder, `dist/ciRecorder.js`, which the release uploads as `forecaster-ci-recorder.mjs`. */
  file: string
  /** `owner/repo` the app was built and released from. */
  repo: string | undefined
  /** The app's version, which its release is tagged `v<version>`. */
  version: string
}

/** The step's release, version and the recorder's sha256. */
export interface CiStep {
  repo: string
  version: string
  sha256: string
}

/** The step of `source`: none where the build names no repo, or the recorder isn't there to hash. */
export async function ciStepOf(source: CiRecorderSource | undefined): Promise<CiStep | undefined> {
  if (source?.repo === undefined) return undefined
  try {
    const sha256 = createHash('sha256')
      .update(await readFile(source.file))
      .digest('hex')
    return { repo: source.repo, version: source.version, sha256 }
  } catch {
    return undefined
  }
}
