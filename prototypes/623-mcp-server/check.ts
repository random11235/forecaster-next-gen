// PROTOTYPE (#623), throwaway: direct engine runs of each question's case, built by hand from the fixture's figures
// (not through forecast/ or the MCP server), to check the answers' dates against.
// Run: npm run build && node prototypes/623-mcp-server/check.ts
import { ENGINE_VERSION, periodEndDate, simulateCase } from '../../dist/engine/index.js'

const OWN = [1, 1, 1, 1, 1, 1, 0, 0] // "Synthetic launch"'s finished tickets in the 8 weeks from 22 Sep to 16 Nov 2026
const run = (
  label: string,
  {
    start = '2026-11-17',
    tickets = 5,
    pace = OWN as number[] | { low: number; high: number },
    growth = { low: 1, high: 2 },
    capacity = undefined as number[] | undefined,
  } = {},
) => {
  const result = simulateCase({
    engineVersion: ENGINE_VERSION,
    seed: 1,
    trials: 10_000,
    maxPeriods: 156,
    question: { kind: 'when' },
    startDate: start,
    periodDays: 7,
    scope: [{ epicId: 'team', rank: 1, baseCount: tickets, currentCount: tickets, doneCount: 0, growth }],
    throughputSamples: pace,
    epicSizeSamples: { low: 0, high: 0 },
    percentiles: [50, 70, 85, 95],
    ...(capacity && { capacity }),
  })
  let done = 0
  const by = (date: string) => {
    done = 0
    result.finishCounts.forEach((count, period) => periodEndDate(start, 7, period) <= date && (done += count))
    return `${(done / 100).toFixed(1)}% by ${date}`
  }
  console.log(label.padEnd(44), [50, 70, 85, 95].map((p) => `${p}%: ${result.percentileDates[p]}`).join('  '), '|', by('2027-02-28'), '|', by('2026-11-24'))
}
run('Q1-3 current')
run('Q4 start 1 Feb 2027', { start: '2027-02-01' })
run('Q5b 4 of 6 people in January (67%)', { capacity: capacityOf(67) })
run('Q5b 66.67%', { capacity: capacityOf(66.67) })
run('Q6 4 tickets', { tickets: 4 })
run('Q6 3 tickets', { tickets: 3 })
run('Q7 high ambiguity', { growth: { low: 1.5, high: 3 } })
run('Q8 range 5-7', { pace: { low: 5, high: 7 } })
run('Q9 no growth', { growth: { low: 1, high: 1 } })
run('Q10 one zero week skipped', { pace: [1, 1, 1, 1, 1, 1, 1, 0] })

/** `percent` capacity on each day of January 2027, as a factor per week from 17 Nov 2026: a week's is the mean of its days'. */
function capacityOf(percent: number): number[] {
  const factors: number[] = []
  for (let week = 0; week < 12; week++) {
    let sum = 0
    for (let day = 0; day < 7; day++) {
      const date = new Date(Date.parse('2026-11-17') + (week * 7 + day) * 86_400_000).toISOString().slice(0, 10)
      sum += date >= '2027-01-01' && date <= '2027-01-31' ? percent / 100 : 1
    }
    factors.push(sum / 7)
  }
  return factors
}
