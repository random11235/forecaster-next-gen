/** All the tool holds of a ticket, as a connector reads it and a saved read keeps it. */
export interface Ticket {
  /** Opaque and stable: the GitHub node id, or the Jira numeric id (not the key, which changes on a move). */
  id: string
  /** The UTC instant of the ticket's last finish; absent while it is open. */
  finishedAt?: string
  /**
   * The query of each choice the read's query names that matches the ticket, as its connector builds them: its labels,
   * its milestone, the picked epic it is beneath. By these each pick's tickets are counted from the one read (#518).
   * Absent where the connector doesn't say, or the read was saved before reads kept them.
   */
  choices?: string[]
}
