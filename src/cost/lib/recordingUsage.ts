import type { RecordingUsageView } from '../../forecast/costingPort.js'
import { USAGE_RECORD_MARKER, writeUsageRecord } from '../usageRecord.js'
import { HARNESSES } from './harnesses.js'

/**
 * The Recording usage page: the recorder records headless Claude Code runs, so the page names its harness and effort
 * levels, and shows a record as the recorder writes it.
 */
export function recordingUsageView(): RecordingUsageView {
  const { name, efforts, provider } = HARNESSES.claudeCode
  const example = writeUsageRecord({
    version: 1,
    runId: '6f1c2b9e-3d4a-4e8b-9a51-0c7d2e8f4b13',
    timestamp: '2026-12-06T09:00:00Z',
    harness: 'claudeCode',
    harnessVersion: '2.1.331',
    effort: 'high',
    models: [{ provider: 'anthropic', id: 'claude-opus-5-5', tokens: { input: 512, output: 41207, cacheWrite: 84211, cacheRead: 2311870 } }],
  })
  return { marker: USAGE_RECORD_MARKER, harness: { harness: 'claudeCode', name, efforts, provider }, example }
}
