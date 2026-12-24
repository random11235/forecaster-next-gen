import type { ForecastLog, ReadableForecastLogs } from '../../ledger/ledger.js'

/** Each stored log read by `readLog`, which throws on one this version can't read: those read, and how many weren't. */
export function readEach<Stored>(stored: readonly Stored[], readLog: (log: Stored) => ForecastLog): ReadableForecastLogs {
  const logs: ForecastLog[] = []
  for (const log of stored) {
    try {
      logs.push(readLog(log))
    } catch {
      // a case or result of a shape this version can't read: counted, not read
    }
  }
  return { logs, unreadable: stored.length - logs.length }
}
