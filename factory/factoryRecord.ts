// Records the usage of the build's Claude Code run on its ticket (#465), from the transcript factory/factoryBuild.ts
// wrote, through the recorder the config's RECORD_USAGE names (factory/factoryUsage.ts). A step of its own, after the
// build's, so the step that runs the agent holds no GitHub token and its result is written before any recording.
//
// It never fails: it logs how the recording went, a `::warning::` if it didn't. Inputs, as environment variables:
// LOG_DIR (the build's, holding `transcript.jsonl`), REPO and TICKET, the config's EFFORT and RECORD_USAGE, and for
// the recorder's `gh`, GH_TOKEN.

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { factoryConfig } from './factoryConfig.ts'
import { recordRun } from './factoryUsage.ts'

const ticket = `${process.env.REPO ?? ''}#${process.env.TICKET ?? ''}`
try {
  const { recordUsage, effort } = factoryConfig()
  const transcript = join(process.env.LOG_DIR ?? '', 'transcript.jsonl')
  if (!process.env.LOG_DIR || !existsSync(transcript)) {
    console.log(`::notice::No usage to record on ${ticket}: the build's agent left no transcript.`)
  } else {
    console.log(await recordRun({ recorder: recordUsage, effort, ticket, lines: readFileSync(transcript, 'utf8').split('\n') }))
  }
} catch (error) {
  console.log(`::warning::The run's usage wasn't recorded on ${ticket}: ${error instanceof Error ? error.message : String(error)}`)
}
