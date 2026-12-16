import type { SavedRead, TeamQuery } from '../../model/savedRead.js'
import type { SetupDraft } from '../../model/setupDraft.js'
import type { KeptFromDraft, MilestoneQueryStorage, QueryTarget, SavedReadStorage, SetupStorage, TeamQueries, TeamQueryStorage } from '../storage.js'

/*
 * The team's setup draft, behind sqliteStorage.ts and webStorage.ts alike: the team's queries and reads in each
 * target, the draft over what's saved; the draft's own fields saved; and "Use these" applying it.
 */

/** Whether setup is open, and reading and saving the team's setup draft. */
type DraftStorage = Pick<SetupStorage, 'setupState' | 'setupDraft' | 'saveSetupDraft'>

/** The team's setup, as its draft needs it: whether setup is open, the draft, and why its reads failed. */
type SetupWithDraft = DraftStorage & Pick<SetupStorage, 'discardSetupDraft' | 'readFailures' | 'saveReadFailures'>

/** The team's saved queries and reads, with its setup draft over them. */
export type TeamQueriesWithDraft = TeamQueries & { setup: SetupWithDraft }

/** A draft with nothing chosen yet: the steps show the saved queries and reads. */
const NO_DRAFT: SetupDraft = { reads: [] }

/**
 * What either storage makes over the queries, reads and setup it keeps (`withDraft`): the targets, the draft's sources
 * and picks' failures saved into it, and "Use these".
 */
export function overSetupDraft(withDraft: TeamQueriesWithDraft): TeamQueryStorage & Pick<SetupStorage, 'saveDraftSources' | 'saveDraftPickFailures'> {
  return {
    saveDraftSources: (teamId, sources) => saveDraftSources(withDraft.setup, teamId, sources),
    saveDraftPickFailures: (teamId, pickFailures) => saveDraftPickFailures(withDraft.setup, teamId, pickFailures),
    teamQueries: (target) => draftedQueries(withDraft, target),
    applySetupDraft: (teamId, kept) => applySetupDraft(withDraft, teamId, kept),
  }
}

/** The team's queries and reads in `target`, as `QueryTarget` says. */
function draftedQueries(withDraft: TeamQueriesWithDraft, target: QueryTarget): TeamQueries {
  return target === 'current' ? current(withDraft) : { milestoneQueries: withDraft.milestoneQueries, reads: withDraft.reads }
}

/**
 * Saves the team's setup draft with `change` made to it, a new one if it has none, while setup is open: whether it did.
 * Setup closed, there is no draft to save into.
 */
function intoDraft(setup: DraftStorage, teamId: string, change: (draft: SetupDraft) => SetupDraft): boolean {
  if (!setup.setupState(teamId).open) return false
  setup.saveSetupDraft(teamId, change(setup.setupDraft(teamId) ?? NO_DRAFT))
  return true
}

/** Saves the draft's sources (`SetupStorage.saveDraftSources`), the rest of it as it was, while setup is open. */
function saveDraftSources(setup: DraftStorage, teamId: string, sources: SetupDraft['sources']): void {
  intoDraft(setup, teamId, ({ sources: _, ...draft }) => ({ ...draft, ...(sources && { sources }) }))
}

/**
 * Saves why the draft's picks failed to read (`SetupStorage.saveDraftPickFailures`), the rest of it as it was, while
 * setup is open.
 */
function saveDraftPickFailures(setup: DraftStorage, teamId: string, pickFailures: SetupDraft['pickFailures']): void {
  intoDraft(setup, teamId, ({ pickFailures: _, ...draft }) => ({ ...draft, ...(pickFailures && { pickFailures }) }))
}

/**
 * The draft over what's saved while setup is open: each query and read the draft's, else the saved one; a read made in
 * setup the query's latest, the saved one, if any, the read before it. Saves go into the draft, a new one if there is
 * none. Setup closed, it is what's saved.
 */
function current({ milestoneQueries: saved, reads: savedReads, setup }: TeamQueriesWithDraft): TeamQueries {
  const draftOf = (teamId: string): SetupDraft | undefined => (setup.setupState(teamId).open ? setup.setupDraft(teamId) : undefined)
  const draftRead = ({ teamId, query }: TeamQuery): SavedRead | undefined => draftOf(teamId)?.reads.find((each) => each.query === query)?.read
  const milestoneQueries: MilestoneQueryStorage = {
    milestoneQuery: (teamId) => draftOf(teamId)?.milestoneQuery ?? saved.milestoneQuery(teamId),
    comparableWorkQuery: (teamId) => draftOf(teamId)?.comparableWorkQuery ?? saved.comparableWorkQuery(teamId),
    saveMilestoneQuery: (teamId, milestoneQuery) => {
      if (!intoDraft(setup, teamId, (draft) => ({ ...draft, milestoneQuery }))) saved.saveMilestoneQuery(teamId, milestoneQuery)
    },
    saveComparableWorkQuery: (teamId, comparableWorkQuery) => {
      if (!intoDraft(setup, teamId, (draft) => ({ ...draft, comparableWorkQuery }))) saved.saveComparableWorkQuery(teamId, comparableWorkQuery)
    },
  }
  const reads: SavedReadStorage = {
    savedRead: (teamQuery) => draftRead(teamQuery) ?? savedReads.savedRead(teamQuery),
    previousRead: (teamQuery) => (draftRead(teamQuery) ? savedReads.savedRead(teamQuery) : savedReads.previousRead(teamQuery)),
    saveRead: (teamQuery, read) => {
      const { teamId, query } = teamQuery
      if (!intoDraft(setup, teamId, (draft) => ({ ...draft, reads: [...draft.reads.filter((each) => each.query !== query), { query, read }] })))
        savedReads.saveRead(teamQuery, read)
    },
  }
  return { milestoneQueries, reads }
}

/**
 * Applies the team's setup draft ("Use these"), if it has one, as `kept` says (`TeamQueryStorage.applySetupDraft`):
 * its queries saved over the saved ones, the reads `kept` names, why reads failed as `kept` has it; then discards it.
 */
function applySetupDraft({ milestoneQueries, reads, setup }: TeamQueriesWithDraft, teamId: string, kept: KeptFromDraft): void {
  const draft = setup.setupDraft(teamId)
  if (!draft) return
  if (draft.milestoneQuery) milestoneQueries.saveMilestoneQuery(teamId, draft.milestoneQuery)
  if (draft.comparableWorkQuery) milestoneQueries.saveComparableWorkQuery(teamId, draft.comparableWorkQuery)
  const savedReads = new Set(kept.reads)
  for (const { query, read } of draft.reads) if (savedReads.has(query)) reads.saveRead({ teamId, query }, read)
  setup.saveReadFailures(teamId, kept.readFailures)
  setup.discardSetupDraft(teamId)
}
