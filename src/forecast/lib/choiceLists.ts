import type { Choice, ChoiceKind, ChoicesOfKind, Connector, Failure } from '../../connectors/connector.js'
import type { Connection } from '../../model/connection.js'
import type { MilestoneQueryStorage } from '../../storage/storage.js'
import { refusalMended, tokenRefused, type Connecting } from './connection.js'

// The query steps' choice lists: each kind's choices as the picker lists them, filtered here or searched in the tracker.

/** A kind of choice as the screens name it: `name` marks a chip or a choice (`fix version`), `heading` heads its list (`Fix versions`). */
export interface KindName {
  name: string
  heading: string
}

/** Each kind of choice as the screens name it, by the kind connectors give it. */
export const KIND_NAMES: Readonly<Record<ChoiceKind, KindName>> = {
  milestone: { name: 'milestone', heading: 'Milestones' },
  fixVersion: { name: 'fix version', heading: 'Fix versions' },
  epic: { name: 'epic', heading: 'Epics' },
  label: { name: 'label', heading: 'Labels' },
}

/**
 * One kind's choices, as the picker lists them: those matching what is typed, less those already picked. A kind
 * `searchedInTracker` has more than the tracker lists, so once something is typed it is searched in the tracker, not
 * filtered here; the tracker's search may match whole words only.
 */
export interface ChoiceList {
  kind: ChoiceKind
  choices: Choice[]
  searchedInTracker: boolean
  /**
   * The query of its choice that is the milestone query, when the milestone query is that one choice: marked "this
   * milestone" in the Comparable work step's lists, as a candidate is, without reading it. None when no choice listed is.
   */
  thisMilestone?: string
  /** Why the tracker couldn't search this kind; none when it could. */
  failure?: string
  /** Where signing in with GitHub again mends the failure, offering that (#545). */
  failureChange?: 'signIn'
}

/** One kind's list as the tracker listed it, filtered here by what is `typed` and less the choices not `unpicked`. */
export function listedHere({ kind, choices, pastLimit }: ChoicesOfKind, typed: string, unpicked: (choice: Choice) => boolean): ChoiceList {
  const matching = choices.filter((choice) => unpicked(choice) && choice.name.toLowerCase().includes(typed.toLowerCase()))
  return { kind, choices: matching, searchedInTracker: pastLimit }
}

/**
 * A list, with the choice in it whose query is the milestone query marked (`thisMilestone`). The Milestone step never
 * lists it, as it is picked there.
 */
export function markedThisMilestone(queries: MilestoneQueryStorage, teamId: string): (list: ChoiceList) => ChoiceList {
  const milestoneQuery = queries.milestoneQuery(teamId)?.query
  return (list) => {
    const marked = list.choices.find((choice) => choice.query === milestoneQuery)
    return marked ? { ...list, thisMilestone: marked.query } : list
  }
}

/** Whether a choice is none of `picks`. */
export function notPicked(picks: Choice[]): (choice: Choice) => boolean {
  const picked = new Set(picks.map((pick) => pick.query))
  return (choice) => !picked.has(choice.query)
}

/** Where the tracker is searched: the team's connector, its connection, and how the EM connects. */
export interface Searching {
  connecting: Pick<Connecting, 'signIn'>
  connection: Connection
  connector: Connector
}

/** One kind's list as the tracker's search finds it for `typed`, less the choices not `unpicked`; or why it couldn't search. */
export async function foundInTracker(
  { connecting, connection, connector }: Searching,
  kind: ChoiceKind,
  typed: string,
  unpicked: (choice: Choice) => boolean,
): Promise<ChoiceList> {
  const found = await connector.searchChoices(kind, typed)
  if (found.ok) return { kind, choices: found.choices.filter(unpicked), searchedInTracker: true }
  const { choicesFailure, choicesChange } = choicesFailed(connecting, connection, found)
  if (choicesChange) return failedList(kind, { choicesFailure, choicesChange })
  return failedList(kind, { choicesFailure: `The tracker couldn’t search its ${KIND_NAMES[kind].heading.toLowerCase()} just now. Try again in a few minutes.` })
}

/** One kind's list the tracker couldn't list or search: none, saying why, and offering to sign in again where that mends it. */
export function failedList(kind: ChoiceKind, { choicesFailure, choicesChange }: ChoicesFailed): ChoiceList {
  return { kind, choices: [], searchedInTracker: true, failure: choicesFailure, ...(choicesChange && { failureChange: choicesChange }) }
}

export const KEYCHAIN_FAILED = 'This computer’s keychain couldn’t give the token, so nothing can be listed. Check it’s unlocked, then open the step again.'

const CHOICES_FAILED = 'The tracker couldn’t list what to pick from just now. Open the step again in a few minutes.'

/** Why a query step's choices couldn't be listed: and, where signing in with GitHub again mends it, offering that. */
export interface ChoicesFailed {
  choicesFailure: string
  choicesChange?: 'signIn'
}

/**
 * Why the tracker couldn't list the choices: in the web build, GitHub refusing the EM's sign-in, which signing in again
 * mends (#545); otherwise to try again.
 */
export function choicesFailed(connecting: Pick<Connecting, 'signIn'>, connection: Connection, { failure }: Failure): ChoicesFailed {
  if (failure === 'unauthorised' && refusalMended(connecting) === 'signIn')
    return { choicesFailure: tokenRefused(connecting, connection), choicesChange: 'signIn' }
  return { choicesFailure: CHOICES_FAILED }
}
