import type { PlanChoice, SubscriptionForm } from '../../forecast/costingPort.js'
import type { CostEdit } from '../../forecast/costingPort.js'
import type { StoredAgentSetup, StoredSubscription } from '../costStorage.js'
import { shown } from './typed.js'

// Pricing plans (docs/design/cost.md, "Drawing cost"; spec #451, ticket #458): metered, per token; or a subscription,
// seats × a fee per seat a month, prorated: a month is 365.25 / 12 days, and a part month counts by its days.

/** The days in a month, on average: part months count by their days. */
export const DAYS_A_MONTH = 365.25 / 12

const MS_PER_DAY = 86_400_000
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/** Each provider's plan page, by models.dev's provider id: the EM checks a subscription's fee there. */
const PLAN_PAGES: Readonly<Record<string, string>> = {
  anthropic: 'https://claude.com/pricing',
  openai: 'https://chatgpt.com/pricing',
}

/** A whole subscription: its seats and its fee. */
export interface Subscription {
  seats: number
  fee: number
}

/** A setup's subscription, if its seats and fee are both typed. */
export function wholeSubscription({ seats, fee }: StoredSubscription): Subscription | undefined {
  return seats === undefined || fee === undefined ? undefined : { seats, fee }
}

/** What a subscription bills over `days` days: seats × fee × the months, part months by their days. */
export const billedOver = ({ seats, fee }: Subscription, days: number): number => (seats * fee * days) / DAYS_A_MONTH

/** The days from `from` to `to`, both `YYYY-MM-DD`; none if `to` is before `from`. */
export const daysBetween = (from: string, to: string): number =>
  Math.max(0, Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / MS_PER_DAY))

/** An amount as a plan names it: whole dollars when whole, else to the cent. */
const feeSaid = (fee: number): string => `$${fee.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(fee) ? 0 : 2, maximumFractionDigits: 2 })}`

/** A setup's plan, as the list and the forecast say it: `metered`, or `subscription · 4 seats × $100/mo, prorated`. */
export function planSaid(setup: Pick<StoredAgentSetup, 'plan' | 'subscription'>): string {
  if (setup.plan === 'metered') return 'metered'
  const whole = wholeSubscription(setup.subscription)
  if (!whole) return 'subscription'
  return `subscription · ${whole.seats} ${whole.seats === 1 ? 'seat' : 'seats'} × ${feeSaid(whole.fee)}/mo, prorated`
}

/** A setup's subscription as its form shows it, with its provider's plan page if known. */
export function subscriptionForm({ model, subscription }: Pick<StoredAgentSetup, 'model' | 'subscription'>): SubscriptionForm {
  const planPage = PLAN_PAGES[model.provider]
  return {
    seats: shown(subscription.seats),
    fee: shown(subscription.fee),
    feeAsOf: subscription.feeAsOf ?? '',
    ...(planPage !== undefined && { planPage }),
  }
}

const isPlan = (value: string): value is PlanChoice => value === 'metered' || value === 'subscription'

const isDate = (value: string): boolean => {
  if (!ISO_DATE.test(value)) return false
  const parsed = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value)
}

/**
 * A plan as typed: metered, keeping the subscription saved; or a subscription, its seats and fee each blank or 0 or
 * more, its fee as of the date typed, or today; or why it was refused.
 */
export function readPlan(
  typed: Extract<CostEdit, { kind: 'setPlan' }>,
  saved: Pick<StoredAgentSetup, 'plan' | 'subscription'>,
  today: string,
): { ok: true; plan: PlanChoice; subscription: StoredSubscription } | { ok: false; error: string } {
  if (!isPlan(typed.plan)) return { ok: false, error: 'Pick the plan: metered or subscription.' }
  const kept = saved.subscription
  if (typed.plan === 'metered') return { ok: true, plan: 'metered', subscription: kept }
  // switched from metered, its fields not shown yet: the subscription kept while metered comes back
  if (saved.plan === 'metered' && [typed.seats, typed.fee, typed.feeAsOf].every((field) => field.trim() === ''))
    return { ok: true, plan: 'subscription', subscription: kept }
  const seats = numberOrBlank(typed.seats)
  if (seats !== undefined && !(Number.isSafeInteger(seats) && seats >= 0)) return { ok: false, error: 'Seats must be a whole number, 0 or more.' }
  const fee = numberOrBlank(typed.fee)
  if (fee !== undefined && !(Number.isFinite(fee) && fee >= 0)) return { ok: false, error: 'The fee must be a number of dollars, 0 or more.' }
  const asOf = typed.feeAsOf.trim()
  if (asOf !== '' && !isDate(asOf)) return { ok: false, error: 'The fee’s as-of date must be a date.' }
  const feeAsOf = asOf !== '' ? asOf : fee === undefined ? undefined : today
  return { ok: true, plan: 'subscription', subscription: { seats, fee, feeAsOf } }
}

/** A typed number, or none if blank; NaN for one that isn't a number. */
function numberOrBlank(typed: string): number | undefined {
  const trimmed = typed.trim()
  return trimmed === '' ? undefined : Number(trimmed)
}
