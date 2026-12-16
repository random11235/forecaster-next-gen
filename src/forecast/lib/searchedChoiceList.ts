import type { ChoiceKind } from '../../connectors/connector.js'
import { choicesFailed, foundInTracker, KEYCHAIN_FAILED, listedHere, markedThisMilestone, notPicked, type ChoiceList } from './choiceLists.js'
import { teamConnection, withTeamQueries, type Connecting } from './connection.js'
import { MILESTONE_QUERY, type StepQuery } from './stepQuery.js'

// A query step's picker searching the tracker for one kind of choice past the limit, as the EM types.

/**
 * Seam B: one kind past the limit, searched in the tracker for `find`, as the Milestone step's picker asks for it while
 * the EM types: the choices the tracker finds, less those already picked. With nothing typed (the find box cleared), it
 * is the first 100 the tracker lists, searching nothing. None before the team connects. Picked means picked for
 * `stepQuery`, the milestone query unless given.
 */
export async function searchedChoiceList(
  connecting: Connecting,
  teamId: string,
  kind: ChoiceKind,
  find: string,
  stepQuery: StepQuery = MILESTONE_QUERY,
): Promise<ChoiceList | undefined> {
  const { milestoneQueries } = withTeamQueries(connecting, 'current')
  const connected = await teamConnection(connecting, teamId)
  if (!connected) return undefined
  if (connected.connector === 'keychainFailed') return { kind, choices: [], searchedInTracker: true, failure: KEYCHAIN_FAILED }
  const unpicked = notPicked(stepQuery.saved(milestoneQueries, teamId)?.picks ?? [])
  const marked = markedThisMilestone(milestoneQueries, teamId)
  const typed = find.trim()
  if (typed !== '') return marked(await foundInTracker(connected.connector, kind, typed, unpicked))
  const choices = await connected.connector.milestoneChoices()
  if (!choices.ok) return { kind, choices: [], searchedInTracker: true, failure: choicesFailed(connecting, connected.connection, choices).choicesFailure }
  const listed = choices.kinds.find((each) => each.kind === kind)
  return listed ? marked(listedHere(listed, '', unpicked)) : { kind, choices: [], searchedInTracker: true }
}
