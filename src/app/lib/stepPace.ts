import { dayMonth, type ComparableWorkPace, type OwnCount, type PairedPeriod, type PickPace } from '../../forecast/index.js'
import { escapeHtml } from '../html.js'

// The Comparable work step's pace (queryStepSection.ts): the pace it leads with, its periods paired as bars, and each
// pick's own pace on its chip.

/**
 * The pace the step leads with: the pace in use as the headline, how far it is from the milestone's own beneath, and
 * the two paired per period as bars, those before the milestone started hatched and those skipped a gap; a cadence over the limit warned of
 * beneath the headline. Nothing until there is a pace.
 */
export function paceHtml(pace: ComparableWorkPace | undefined): string {
  if (pace?.said.inUse === undefined) return ''
  const comparing = pace.periods.some((period) => period.comparableWork !== undefined)
  const delta =
    pace.comparison !== undefined
      ? `\n            <p class="delta ${pace.comparison.versus.kind}">${escapeHtml(pace.said.comparison ?? '')}</p>`
      : comparing
        ? ''
        : '\n            <p class="delta">Add comparable work to measure pace from it.</p>'
  const overLimit = pace.said.overLimit === undefined ? '' : `\n            <p class="note warn">⚠ ${escapeHtml(pace.said.overLimit)}</p>`
  const counted = pace.periods.filter((period) => !period.skipped)
  const top = Math.max(1, ...counted.flatMap((period) => [ownCount(period.own) ?? 0, period.comparableWork ?? 0]))
  const periods = pace.periods.map((period) => periodHtml(period, top)).join('\n')
  const own = pace.periods.some((period) => ownCount(period.own) !== undefined)
  const legend = `${comparing ? '<i class="comparable"></i> comparable work ' : ''}${own ? '<i class="own"></i> the milestone’s own' : ''}${pace.periods.some((period) => period.own?.kind === 'beforeStart') ? ' <i class="before"></i> before it started' : ''}${pace.periods.some((period) => period.skipped) ? ' <span class="gap">–</span> skipped' : ''}`
  return `
          <div class="step-pace">
            <p class="headline">${escapeHtml(pace.said.inUse)} <small>${escapeHtml(pace.said.from ?? '')}</small></p>${overLimit}${delta}
            <ol class="pairs" aria-label="Tickets finished each period, oldest first">
${periods}
            </ol>
            <p class="legend">${legend}</p>
          </div>`
}

/** Tallest bar's height, in pixels. */
const PAIR_HEIGHT = 80

/**
 * One period's pair of bars: comparable work's, when it has a query, beside the milestone's own, when its read is
 * complete and reaches the period, hatched before it started; a gap in their place when the EM skipped it, its counts
 * still in its title.
 */
function periodHtml({ start, own, comparableWork, skipped }: PairedPeriod, top: number): string {
  const milestone = ownCount(own)
  const beforeStart = own?.kind === 'beforeStart'
  const bar = (count: number, kind: string): string => `<i class="${kind}" style="height:${Math.max(2, Math.round((count / top) * PAIR_HEIGHT))}px"></i>`
  const said = `${dayMonth(start)}: ${[
    ...(comparableWork === undefined ? [] : [`comparable work ${comparableWork}`]),
    ...(milestone === undefined ? [] : [`the milestone’s own ${milestone}`]),
    ...(own?.kind === 'notRead' ? ['the milestone’s own not read'] : []),
  ].join(', ')}${beforeStart ? ', before it started' : ''}${skipped ? ', skipped' : ''}`
  const bars = skipped
    ? '<i class="bar gap"></i>'
    : `${comparableWork === undefined ? '' : bar(comparableWork, 'comparable')}${milestone === undefined ? '' : bar(milestone, beforeStart ? 'before' : 'own')}`
  return `              <li class="period${beforeStart ? ' before' : ''}${skipped ? ' skipped' : ''}" title="${escapeHtml(said)}"><span class="two">${bars}</span><span class="when">${escapeHtml(dayMonth(start))}</span></li>`
}

/** The milestone's own count a period shows as a bar: none where its read doesn't reach, or without one. */
function ownCount(own: OwnCount | undefined): number | undefined {
  return own === undefined || own.kind === 'notRead' ? undefined : own.count
}

/** A pick's chip's own pace: its strip of the periods paired, how many it finished, and with several picks how many only it brings in. */
export function pickPaceHtml(pick: PickPace | undefined): string {
  if (!pick) return ''
  const top = Math.max(1, ...pick.strip)
  const strip = pick.strip.map((count) => `<i style="height:${Math.round((count / top) * 12)}px"></i>`).join('')
  const only = pick.onlyHere === undefined ? '' : `, +${pick.onlyHere} only here`
  return ` <span class="strip" role="img" aria-label="Finished each period: ${pick.strip.join(', ')}">${strip}</span> <span class="kind">${pick.finished} finished${only}</span>`
}
