/**
 * A finished ticket with comments that open with a given marker, as a connector reads it (spec #451, "Reading marked
 * comments"): its id, where the tracker shows it, when it finished, and those comments' bodies, nothing else of them.
 * A general read: it knows nothing of what the marker marks.
 */
export interface MarkedTicket {
  /** Opaque and stable, as `Ticket.id`. */
  id: string
  /** Where the tracker shows the ticket, for a screen to link to. */
  url: string
  /** The UTC instant of its last finish. */
  finishedAt: string
  /**
   * The id of the ticket it is a leaf of (a GitHub sub-issue's parent, a Jira child issue's), where the connector reads
   * one; a run id posted on both counts on the leaf.
   */
  parentId?: string
  /** The bodies of its comments that open with the marker, oldest first; never their authors. */
  comments: string[]
}
