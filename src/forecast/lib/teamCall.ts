import type { ChoicesResult } from '../../connectors/connector.js'
import type { Connection } from '../../model/connection.js'
import type { Team } from '../../model/team.js'
import type { Storage } from '../../storage/storage.js'
import type { CostingPort } from '../costingPort.js'
import type { FiguresShown } from '../figureSet.js'
import type { Connecting } from './connection.js'
import { calendarDayIn, type ReadClock } from './pace.js'
import { DEFAULT_SETTINGS, type ForecastSettings } from './settings.js'
import type { SetupContext } from './setup.js'
import type { TeamContext } from './teamContext.js'
import type { TrackerReads } from './trackerReads.js'

/** The time, as the EM's computer tells it: the UTC instant now, and the EM's time zone (an IANA name). */
export interface Clock {
  now(): string
  timeZone: string
}

/**
 * What the team's handle is opened on: where everything is stored, the clock, the settings (`DEFAULT_SETTINGS` unless
 * given), and, in the local server build, what it connects a tracker with; the browser build connects nothing, so its
 * views have no Connect or query step. Either build costs with `costing`, unless built or launched without cost.
 */
export interface ForecastingOptions {
  storage: Storage
  connecting?: Connecting
  clock: Clock
  settings?: ForecastSettings
  costing?: CostingPort
  /** What each showing of the Milestone forecast hands its figure set to (#634): the export, where it sends; none, and nothing is called. */
  figuresShown?: FiguresShown
}

/**
 * What one call of the team's handle reads and saves with: what the views read with (`TeamContext`), and, in the local
 * server build, what setup and its steps read and save with (`reading`), whose connectors list the milestone choices
 * once in the call. The browser build has none.
 */
export interface TeamCall extends TeamContext {
  /**
   * Code both builds reach reads `reading` as optional, as the browser build has none (`reading &&`): the Inputs
   * screen, a search, a renamed milestone followed. Code only the local server build's screens reach takes it through
   * `connected`, which throws without it: setup's forms, a skip, the candidates.
   */
  reading: SetupContext | undefined
  /**
   * Hands the milestone choices this call listed, when they were listed, on to the next call, for the screen a submit
   * redirects to, which would otherwise ask the tracker for them again a moment later.
   */
  handOn(): void
}

/** What setup and its steps read and save with: a submit of one in the browser build, which never sends one, throws. */
export function connected({ reading }: TeamCall): SetupContext {
  if (!reading) throw new Error('The browser build connects no tracker.')
  return reading
}

/**
 * The team's calls, adding the default team on first launch, when nothing is stored yet: a fresh one for each handle
 * call. The milestone choices a call hands on (`handOn`) are listed again by none of the next call's connectors for
 * the same connection and token, if it is made within `HANDED_FOR_MS`; any later call lists them afresh.
 */
export function openTeamCalls({ storage, connecting, clock, settings = DEFAULT_SETTINGS, costing }: ForecastingOptions): () => TeamCall {
  const teamId = (storage.teams()[0] ?? addDefaultTeam(storage, clock.now())).id
  const { timeZone } = clock
  const tracker: TrackerReads | undefined = connecting && { ...connecting, timeZone }
  let handed: Listed | undefined
  return () => {
    const readAt = clock.now()
    const at: ReadClock = { readAt, today: calendarDayIn(timeZone)(readAt), timeZone }
    const fresh = handed && Date.parse(readAt) - Date.parse(handed.listedAt) <= HANDED_FOR_MS ? handed : undefined
    handed = undefined
    const listing = connecting && listingOnce(connecting, readAt, fresh)
    // with a costing, the milestone query's read reaches its start date, for spent so far
    const reading = listing && { ...listing.connecting, milestoneInputs: storage, today: at.today, timeZone, ...(costing && { reachesStart: true }) }
    const handOn = (): void => void (handed = listing?.listed())
    return { storage, teamId, settings, at, tracker, reading, handOn, ...(costing && { costing }) }
  }
}

/**
 * Adds the one team everything is stored under, installed at `installedAt`. The MVP has no team screen, so the EM never
 * sees it: its facts are the ones the EM types in, read from no board or repository.
 */
function addDefaultTeam(storage: Storage, installedAt: string): Team {
  const team: Team = { id: 'team', name: 'My team', source: 'manual', sourceRef: '', installedAt }
  storage.saveTeam(team)
  return team
}

/** How long after a call the choices it handed on serve the next: the redirect that follows a submit comes at once. */
const HANDED_FOR_MS = 10_000

/** The milestone choices a call listed, for the connection and token they were listed with, and when. */
interface Listed {
  connection: Connection
  token: string
  listedAt: string
  choices: ChoicesResult
}

/**
 * `connecting`, but its connectors ask the tracker for the milestone choices once between them, however often asked,
 * and not at all for those `handed` on, for the same connection and token; and the choices last listed, if they were
 * (`listed`), to hand on in turn.
 */
function listingOnce(connecting: Connecting, readAt: string, handed: Listed | undefined): { connecting: Connecting; listed: () => Listed | undefined } {
  let listing: Promise<ChoicesResult> | undefined
  let listed: Listed | undefined
  return {
    connecting: {
      ...connecting,
      connector: (connection, token) => {
        const connector = connecting.connector(connection, token)
        const kept = handed && handed.token === token && JSON.stringify(handed.connection) === JSON.stringify(connection) ? handed.choices : undefined
        const list = async (): Promise<ChoicesResult> => {
          const choices = kept ?? (await connector.milestoneChoices())
          // a failure is no listing to keep: the next call asks again
          // handed on again, they keep when they were listed, so they never outlive `HANDED_FOR_MS`
          if (choices.ok) listed = { connection, token, listedAt: kept && handed ? handed.listedAt : readAt, choices }
          return choices
        }
        return {
          milestoneChoices: () => (listing ??= list()),
          searchChoices: (kind, text) => connector.searchChoices(kind, text),
          read: (query, finishedSince) => connector.read(query, finishedSince),
          ...(connector.markedTickets && { markedTickets: connector.markedTickets.bind(connector) }),
          ...(connector.ticketsByRef && { ticketsByRef: connector.ticketsByRef.bind(connector) }),
        }
      },
    },
    listed: () => listed,
  }
}
