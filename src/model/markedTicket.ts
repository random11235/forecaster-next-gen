/**
 * A ticket with comments that open with a given marker, as a connector reads it (spec #451, "Reading marked
 * comments"): its id, where the tracker shows it, when it finished, and those comments' bodies, nothing else of them.
 * A finished ticket, or a parent finished or not (spec #489, shared usage: ADR 0012), with its leaves. A general read:
 * it knows nothing of what the marker marks.
 */
export interface MarkedTicket {
  /** Opaque and stable, as `Ticket.id`. */
  id: string
  /** Where the tracker shows the ticket, for a screen to link to. */
  url: string
  /** The UTC instant of its last finish; none for a parent not finished. */
  finishedAt?: string
  /**
   * The id of the ticket it is a leaf of (a GitHub sub-issue's parent, a Jira child issue's), where the connector reads
   * one; a run id posted on both counts on the leaf.
   */
  parentId?: string
  /**
   * A parent's leaves (GitHub sub-issues, Jira child issues), beneath it through any sub-parents, finished or not, as
   * the read found them; none on a ticket with no children.
   */
  leaves?: MarkedLeaf[]
  /** The bodies of its comments that open with the marker, oldest first; never their authors. */
  comments: string[]
}

/** A leaf beneath a parent: its id, as `Ticket.id`, and when it finished, none while it is open. */
export interface MarkedLeaf {
  id: string
  finishedAt?: string
}

/**
 * A ticket read by its ref, a GitHub issue's number or a Jira issue's key (spec #489, "Counted at once"): its id, as
 * `Ticket.id`, where the tracker shows it, when it finished, none while it is open, and a parent's leaves; whatever its
 * comments.
 */
export interface TicketByRef {
  id: string
  url: string
  finishedAt?: string
  /** A parent's leaves, as `MarkedTicket.leaves`; none on a ticket with no children. */
  leaves?: MarkedLeaf[]
}
